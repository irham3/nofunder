import { formatEther } from "viem/utils";

export interface Snapshot {
  rpId: string;
  configured: boolean;
  ready: boolean;
  running: boolean;
  lastError?: string;
  available: string | null;
  returnAddress?: string;
  wallets: { address: string; wei: string }[];
  drops: { at: number; wallet: string; status: string; txHash?: string }[];
  deposit?: { address: string; minAmount: string | null; expiresAt: string | null; status: string };
}

/** An error the keeper answered with, as opposed to no keeper answering at all. */
export class KeeperError extends Error {}

export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(
    path,
    body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  const value: unknown = await response.json();
  if (!response.ok) {
    const message = typeof value === "object" && value && "error" in value ? String(value.error) : response.statusText;
    throw new KeeperError(message);
  }
  return value as T;
}

export const scanUrl = (kind: "address" | "tx", id: string): string =>
  `https://bscscan.com/${kind}/${encodeURIComponent(id)}`;

export function statusText({ configured, lastError, ready, running }: Snapshot): string {
  if (!configured) return "Read-only: add your partner API key to .env and restart.";
  if (lastError) return lastError;
  if (!ready) return "No agent yet. List your new wallets and sign the rules.";
  return running ? "Keeper is running." : "Keeper is paused.";
}

/** An address that is paid or closed must not invite another transfer. */
export function depositText(deposit: NonNullable<Snapshot["deposit"]>): string {
  if (deposit.status !== "PENDING_DEPOSIT") return `Deposit status: ${deposit.status}. Do not send to that address again.`;
  const minimum = deposit.minAmount ? `${formatEther(BigInt(deposit.minAmount))} BNB` : "not stated";
  if (!deposit.expiresAt) return `Send BNB on BNB Chain to ${deposit.address}. Minimum: ${minimum}.`;
  const expires = new Date(deposit.expiresAt);
  if (expires.getTime() <= Date.now()) return "That deposit address has expired. Send nothing to it.";
  return `Send BNB on BNB Chain to ${deposit.address} before ${expires.toLocaleString()}. Minimum: ${minimum}.`;
}

/** One passkey, one signature: the agent, its rules and the keeper's permission. */
export async function createAgent(rpId: string, form: FormData, onSigned: () => void): Promise<void> {
  const { createPasskey, forgetPasskey, signWithPasskey } = await import("./passkey.ts");
  const passkey = await createPasskey(rpId);
  let options: PublicKeyCredentialRequestOptionsJSON;
  try {
    ({ options } = await api<{ options: PublicKeyCredentialRequestOptionsJSON }>("/api/setup", {
      credentialId: passkey.id,
      publicKey: passkey.publicKey,
      wallets: String(form.get("wallets")).split(/\s+/).filter(Boolean),
      returnAddress: String(form.get("returnAddress")).trim(),
    }));
  } catch (error) {
    // Nothing is signed yet, so this passkey can never own an agent.
    await forgetPasskey(rpId, passkey.id);
    throw error;
  }
  const credential = await signWithPasskey(options);
  onSigned();
  await api("/api/setup/submit", { credential });
}
