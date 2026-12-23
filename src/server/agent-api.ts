import {
  AgentApiError,
  createGrantCredential,
  createIdempotencyKey,
  verifyAgentCreateIntent,
  verifyPasskeyChallenge,
  type AgentApi,
  type GenerateIntentResponse,
  type OwnerWallet,
  type SignedData,
} from "@near-intents-agent-api/sdk";
import { isDeepStrictEqual } from "node:util";
import { createPublicClient, http, type Address } from "viem";
import { bsc } from "viem/chains";
import { BNB, buildPolicy, CHAIN, DROP, MAX_SPEND } from "../core/policy.ts";
import { Refused, type KeeperPort } from "./keeper.ts";

export const newKey = (): string => createIdempotencyKey();

export function bscBalance(rpcUrl: string): (address: Address) => Promise<bigint> {
  const client = createPublicClient({ chain: bsc, transport: http(rpcUrl) });
  return (address) => client.getBalance({ address });
}

export async function availableWei(api: AgentApi, agentId: string): Promise<bigint> {
  const { balances } = await api.getBalances(agentId);
  return BigInt(balances.find((b) => b.asset_id === BNB)?.available_raw ?? "0");
}

/** An API error document (not a proxy page) rejecting the request for good. */
function isRefusal(error: unknown): error is AgentApiError {
  if (!(error instanceof AgentApiError) || !error.layer || error.retryable) return false;
  if (error.status === 429 || error.code === "idempotency_in_progress") return false;
  return error.status >= 400 && error.status < 500;
}

export function keeperPort(api: AgentApi, walletWei: (a: Address) => Promise<bigint>): KeeperPort {
  return {
    walletWei,
    availableWei: (agentId) => availableWei(api, agentId),
    async withdraw({ agentId, grantToken, wallet, key }) {
      try {
        const result = await api.forGrant(grantToken).withdraw(
          agentId,
          {
            asset: BNB,
            chain: CHAIN,
            recipient: wallet.toLowerCase(),
            amount_out: DROP.toString(),
            max_amount_in: MAX_SPEND.toString(),
            confidential: true,
          },
          { idempotencyKey: key },
        );
        return result.correlation_id;
      } catch (error) {
        // Anything else is retried with the same key: a new one is safe only if nothing was sent.
        if (isRefusal(error)) throw new Refused(error.code);
        throw error;
      }
    },
    async status(correlationId) {
      const { status, failure_code, details } = await api.getStatus(correlationId);
      // Only money movements carry a payment hash; the other kinds of status do not have the field.
      const hash = details && "destination_tx_hash" in details ? details.destination_tx_hash : undefined;
      return { status, failureCode: failure_code, txHash: typeof hash === "string" ? hash : undefined };
    },
  };
}

export interface PasskeyOwner {
  credentialId: string;
  publicKey: string;
  rpId: string;
  origin: string;
}

const GRANT_DAYS = 90;

/** Builds the one signature that creates the agent, its rules and the keeper's grant. */
export async function prepareAgent(api: AgentApi, owner: PasskeyOwner, destinations: Address[]) {
  const { token, commitment } = createGrantCredential();
  const grant = {
    label: "Nofunder keeper",
    credential: commitment,
    expires_at: new Date(Date.now() + GRANT_DAYS * 86_400_000).toISOString(),
  };
  const signer: OwnerWallet = {
    type: "passkey",
    credential_id: owner.credentialId,
    public_key: owner.publicKey,
    rp_id: owner.rpId,
    origin: owner.origin,
  };
  const policy = buildPolicy(destinations);
  const generated = await api.generateIntent({
    type: "agent_create",
    name: "Nofunder gas keeper",
    owner: signer,
    policy,
    grant,
  });
  // The SDK checks that the hash matches the server's preview, not that the preview is what we sent.
  if (!isDeepStrictEqual(generated.preview.policy, policy) || !isDeepStrictEqual(generated.signer, signer)) {
    throw new Error("the API changed the rules or the owner; nothing was signed");
  }
  // Never ask the owner to sign something we have not checked against what we asked for.
  verifyAgentCreateIntent(generated, { grant });
  if (!verifyPasskeyChallenge(generated)) throw new Error("passkey challenge does not match the preview");
  return { generated, token };
}

export async function submitAgent(
  api: AgentApi,
  generated: GenerateIntentResponse,
  credential: unknown,
): Promise<void> {
  const signed = { ...generated.intent, credential } as SignedData;
  await api.submitIntent({
    type: "agent_create",
    correlation_id: generated.correlation_id,
    signed_data: signed,
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    const status = await api.getStatus(generated.correlation_id, { waitMs: 30_000 });
    if (status.status === "SUCCESS") return;
    if (status.status !== "PROCESSING" && status.status !== "QUEUED") {
      throw new Error(`agent creation ${status.status}: ${status.failure_code ?? "no code"}`);
    }
  }
  throw new Error("agent creation is still processing, try again in a minute");
}
