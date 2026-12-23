import type { AgentApi, GenerateIntentResponse } from "@near-intents-agent-api/sdk";
import type { Address } from "viem";
import { BNB, DROP, MAX_SPEND, parseAddress, parseWallets } from "../core/policy.ts";
import { availableWei, newKey, prepareAgent, submitAgent } from "./agent-api.ts";
import type { Deposit, Store } from "./store.ts";

export class BadRequest extends Error {}

export interface App {
  state(): Promise<unknown>;
  post(path: string, body: Record<string, unknown>): Promise<unknown>;
}

/** A second address now would untrack this deposit, and its arrival must restart the drop clock. */
const ARRIVING = new Set(["PENDING_DEPOSIT", "QUEUED", "PROCESSING"]);

/** An unpaid address keeps its status for a day after it expires, so the date decides too. */
function isArriving({ status, expiresAt }: Deposit): boolean {
  const expired = status === "PENDING_DEPOSIT" && expiresAt !== null && Date.parse(expiresAt) <= Date.now();
  return ARRIVING.has(status) && !expired;
}

interface AppDeps {
  api: AgentApi | null;
  store: Store;
  walletWei: (address: Address) => Promise<bigint>;
  origin: string;
}

function text(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  if (typeof value !== "string" || !value) throw new BadRequest(`${name} is required`);
  return value;
}

export function createApp({ api, store, walletWei, origin }: AppDeps): App {
  let setup: { generated: GenerateIntentResponse; token: string; wallets: Address[]; returnAddress?: Address } | null =
    null;

  const client = (): AgentApi => {
    if (!api) throw new BadRequest("set NEAR_INTENTS_AGENT_API_KEY in .env and restart");
    return api;
  };

  const routes: Record<string, (body: Record<string, unknown>) => Promise<unknown>> = {
    async "/api/setup"(body) {
      if (store.read().agentId) throw new BadRequest("an agent already exists in .nofunder/state.json");
      const wallets = parseWallets(body.wallets);
      const returnAddress = body.returnAddress ? parseAddress(body.returnAddress) : undefined;
      const owner = {
        credentialId: text(body, "credentialId"),
        publicKey: text(body, "publicKey"),
        rpId: new URL(origin).hostname,
        origin,
      };
      const destinations = returnAddress ? [...wallets, returnAddress] : wallets;
      const prepared = await prepareAgent(client(), owner, destinations);
      setup = { ...prepared, wallets, returnAddress };
      return { options: prepared.generated.intent.payload };
    },

    async "/api/setup/submit"(body) {
      if (!setup) throw new BadRequest("start the setup again");
      const { generated, token, wallets, returnAddress } = setup;
      await submitAgent(client(), generated, body.credential);
      store.write({
        ...store.read(),
        wallets,
        returnAddress,
        agentId: generated.agent_id,
        grantToken: token,
      });
      setup = null;
      return { ok: true };
    },

    async "/api/deposit"() {
      const state = store.read();
      if (!state.agentId) throw new BadRequest("create the agent first");
      if (state.deposit && isArriving(state.deposit)) return state.deposit;
      const result = await client().deposit(state.agentId, { origin_asset: BNB }, { idempotencyKey: newKey() });
      if (result.type !== "deposit" || !result.details.deposit_address) {
        throw new Error("no deposit address returned; send nothing");
      }
      const deposit = {
        correlationId: result.correlation_id,
        address: result.details.deposit_address,
        minAmount: result.details.min_amount ?? null,
        expiresAt: result.details.expires_at ?? null,
        status: result.status,
      };
      store.write({ ...store.read(), deposit });
      return deposit;
    },

    async "/api/keeper"(body) {
      const state = store.read();
      if (!state.agentId) throw new BadRequest("create the agent first");
      const running = body.running === true;
      store.write({ ...state, running, lastError: running ? undefined : state.lastError });
      return { running };
    },

    /** Sends one drop-sized piece of the leftover back to the owner's return address. */
    async "/api/return"() {
      const state = store.read();
      if (!state.returnAddress) throw new BadRequest("no return address was signed into the policy");
      if (state.pending) throw new BadRequest("a withdrawal is already in flight");
      store.write({ ...state, running: false, pending: { key: newKey(), wallet: state.returnAddress } });
      return { queued: true };
    },
  };

  return {
    async state() {
      const { grantToken, ...state } = store.read();
      const wallets = await Promise.all(
        state.wallets.map(async (address) => ({ address, wei: (await walletWei(address)).toString() })),
      );
      const available = api && state.agentId ? (await availableWei(api, state.agentId)).toString() : null;
      return {
        ...state,
        wallets,
        available,
        configured: api !== null,
        rpId: new URL(origin).hostname,
        ready: Boolean(grantToken),
        dropWei: DROP.toString(),
        maxSpendWei: MAX_SPEND.toString(),
      };
    },
    async post(path, body) {
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined;
      if (!route) throw new BadRequest("unknown route");
      return route(body);
    },
  };
}
