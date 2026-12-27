import type { AgentApi, GenerateIntentResponse } from "@near-intents-agent-api/sdk";
import { formatEther, type Address } from "viem";
import { BNB, MAX_SPEND, parseAddress, parseWallets } from "../core/policy.ts";
import { availableWei, awaitAgent, newKey, prepareAgent, submitAgent } from "./agent-api.ts";
import { BadRequest, isKeyRefusal, isRefusal } from "./errors.ts";
import type { Connection } from "./connection.ts";
import { FINAL, finishCreation, isUnknown } from "./keeper.ts";
import type { Deposit, Store } from "./store.ts";

export interface App {
  state(): Promise<unknown>;
  post(path: string, body: Record<string, unknown>): Promise<unknown>;
}

/** A second address now would untrack this deposit, and its arrival must restart the drop clock. */
const ARRIVING = new Set(["PENDING_DEPOSIT", "QUEUED", "PROCESSING"]);

/** An unpaid address keeps its status for a day after it expires, so the date decides too. */
function isExpired({ status, expiresAt }: Deposit): boolean {
  return status === "PENDING_DEPOSIT" && expiresAt !== null && Date.parse(expiresAt) <= Date.now();
}

interface AppDeps {
  connection: Connection;
  store: Store;
  walletWei: (address: Address) => Promise<bigint>;
  origin: string;
}

function text(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  if (typeof value !== "string" || !value) throw new BadRequest(`${name} is required`);
  return value;
}

async function settled<T>(work: Promise<T>): Promise<{ value?: T; error?: unknown }> {
  try {
    return { value: await work };
  } catch (error) {
    return { error };
  }
}

export function createApp({ connection, store, walletWei, origin }: AppDeps): App {
  let setup: { generated: GenerateIntentResponse; token: string; wallets: Address[]; returnAddress?: Address } | null =
    null;

  const client = (): AgentApi => {
    const api = connection.api();
    if (!api) throw new BadRequest("Connect a partner key first");
    return api;
  };

  /** A key that ran out before any agent exists shows only when a request is turned down. */
  let keyRefused = false;
  let opening: Promise<Deposit> | null = null;
  const openDeposit = async (): Promise<Deposit> => {
    const state = store.read();
    if (!state.agentId) throw new BadRequest("Sign the rules first");
    const old = state.deposit;
    if (old && ARRIVING.has(old.status)) {
      if (!isExpired(old)) return old;
      // The saved status may be stale. If money did arrive, the keeper settles it before a new address.
      const live = await client().getStatus(old.correlationId);
      if (live.status !== "PENDING_DEPOSIT" && live.status !== "FAILED") return old;
    }
    const result = await client().deposit(state.agentId, { origin_asset: BNB }, { idempotencyKey: newKey() });
    if (result.type !== "deposit" || !result.details.deposit_address) {
      throw new BadRequest("NEAR gave no deposit address. Send nothing, and ask again in a minute");
    }
    const deposit = {
      correlationId: result.correlation_id,
      address: result.details.deposit_address,
      minAmount: result.details.min_amount ?? null,
      expiresAt: result.details.expires_at ?? null,
      status: result.status,
    };
    const fresh = store.read();
    // Any status that is not final can still bring money in, so the keeper goes on watching it.
    const replaced = fresh.deposit && !FINAL.has(fresh.deposit.status) ? [fresh.deposit.correlationId] : [];
    store.write({ ...fresh, deposit, replacedDeposits: [...(fresh.replacedDeposits ?? []), ...replaced] });
    return deposit;
  };

  const routes: Record<string, (body: Record<string, unknown>) => Promise<unknown>> = {
    async "/api/key"(body) {
      await connection.connect(text(body, "key").trim(), store.read().agentId);
      keyRefused = false;
      return { ok: true };
    },

    async "/api/setup"(body) {
      const { agentId, creating } = store.read();
      if (agentId) throw new BadRequest("An agent already exists on this computer");
      if (creating) throw new BadRequest("NEAR is still creating the agent you signed");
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
      if (!setup) throw new BadRequest("The keeper restarted in between. Nothing was created, so sign again");
      const { generated, token, wallets, returnAddress } = setup;
      const before = store.read();
      if (before.agentId || before.creating) throw new BadRequest("An agent was already signed in another window. Reload this page");
      const creating = { correlationId: generated.correlation_id, agentId: generated.agent_id, grantToken: token, wallets, returnAddress, at: Date.now() };
      // Saved before it is handed in: if the answer is lost, the keeper asks NEAR how it ended.
      store.write({ ...before, creating, lastError: undefined });
      setup = null;
      try {
        await submitAgent(client(), generated, body.credential);
      } catch (error) {
        if (isRefusal(error)) finishCreation(store, creating, "FAILED", Date.now());
        throw error;
      }
      // From here on NEAR has the signature. If its answer is lost, the keeper asks again.
      const status = await settled(awaitAgent(client(), generated));
      if (status.value) finishCreation(store, creating, status.value, Date.now());
      else console.error("NEAR Intents:", status.error);
      return { ok: true };
    },

    /** Requests that overlap share one answer, so neither can replace the other's address. */
    async "/api/deposit"() {
      opening ??= openDeposit().finally(() => {
        opening = null;
      });
      return opening;
    },

    async "/api/keeper"(body) {
      const state = store.read();
      if (!state.agentId) throw new BadRequest("Sign the rules first");
      const running = body.running === true;
      store.write({ ...state, running, lastError: running ? undefined : state.lastError });
      return { running };
    },

    /** Sends one drop-sized piece of the leftover back to the owner's return address. */
    async "/api/return"() {
      const state = store.read();
      if (!state.returnAddress) throw new BadRequest("You signed no return address, so nothing can return");
      if (state.pending) throw new BadRequest("A payment is already on its way. Wait until the logbook shows it");
      if (!state.agentId || (await availableWei(client(), state.agentId)) < MAX_SPEND) throw new BadRequest(`Your balance is below ${formatEther(MAX_SPEND)} BNB, too little for one return`);
      const fresh = store.read();
      if (fresh.pending) throw new BadRequest("A payment is already on its way. Wait until the logbook shows it");
      store.write({ ...fresh, running: false, pending: { key: newKey(), wallet: state.returnAddress, tried: false } });
      return { queued: true };
    },
  };

  return {
    /** One source that does not answer leaves its own part unknown. The rest of the page still works. */
    async state() {
      const api = connection.api();
      const { wallets, agentId, returnAddress, grantToken, deposit, drops, running, lastError, pending, creating } = store.read();
      const [balances, available] = await Promise.all([
        Promise.allSettled(wallets.map(walletWei)),
        api && agentId ? settled(availableWei(api, agentId)) : null,
      ]);
      const failed = available?.error;
      if (failed) console.error("NEAR Intents:", failed);
      return {
        returnAddress,
        deposit,
        drops,
        running,
        lastError,
        wallets: wallets.map((address, i) => ({ address, wei: balances[i]?.status === "fulfilled" ? balances[i].value.toString() : null })),
        available: available?.value?.toString() ?? null,
        configured: api !== null,
        keyRefused: keyRefused || isKeyRefusal(failed),
        nearDown: failed !== undefined && !isKeyRefusal(failed),
        chainDown: balances.some((balance) => balance.status === "rejected"),
        creating: creating !== undefined,
        paying: pending ? { wallet: pending.wallet, unknown: isUnknown(pending) } : null,
        rpId: new URL(origin).hostname,
        ready: Boolean(grantToken),
      };
    },
    async post(path, body) {
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined;
      if (!route) throw new BadRequest("unknown route");
      try {
        return await route(body);
      } catch (error) {
        if (isKeyRefusal(error)) {
          keyRefused = true;
          throw new BadRequest("NEAR Intents does not accept your partner key any more. No money moved");
        }
        if (isRefusal(error)) throw new BadRequest(`NEAR Intents refused this request (${error.code}). No money moved`);
        throw error;
      }
    },
  };
}
