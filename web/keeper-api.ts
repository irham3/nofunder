import { formatEther } from "viem/utils";

export interface Snapshot {
  rpId: string;
  configured: boolean;
  ready: boolean;
  running: boolean;
  lastError?: string;
  available: string | null;
  returnAddress?: string;
  wallets: { address: string; wei: string | null }[];
  /** NEAR turned the saved key down: it was revoked or ran out. */
  keyRefused: boolean;
  nearDown: boolean;
  chainDown: boolean;
  /** Signed, and NEAR has not said yet that the agent exists. */
  creating: boolean;
  paying: { wallet: string; unknown: boolean } | null;
  drops: { at: number; wallet: string; status: string; txHash?: string }[];
  deposit?: { address: string; minAmount: string | null; expiresAt: string | null; status: string };
}

/** An error the keeper answered with, as opposed to no keeper answering at all. */
export class KeeperError extends Error {}

/** Longer than any single answer the keeper waits for, so its own message arrives first. */
const PATIENCE_MS = 180_000;

export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    ...(body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(PATIENCE_MS),
  });
  const value: unknown = await response.json();
  if (!response.ok) {
    const message = typeof value === "object" && value && "error" in value ? String(value.error) : response.statusText;
    throw new KeeperError(message);
  }
  return value as T;
}

export const scanUrl = (kind: "address" | "tx", id: string): string =>
  `https://bscscan.com/${kind}/${encodeURIComponent(id)}`;

export const STEPS = ["Connect your key", "Sign the rules", "Deposit once", "Turn it on"] as const;

/** The first step still to do. After the last one the keeper needs no guide. */
export function stepOf({ configured, keyRefused, ready, available, deposit, drops, running }: Snapshot): number {
  if (!configured || (keyRefused && !ready)) return 0;
  if (!ready) return 1;
  if (running || drops.length > 0) return STEPS.length;
  const funded = deposit?.status === "SUCCESS" || (available !== null && BigInt(available) > 0n);
  return funded ? 3 : 2;
}

/** An address that is paid or closed must not invite another transfer. */
export function depositNote(deposit: NonNullable<Snapshot["deposit"]>): { open: boolean; note: string } {
  if (deposit.status === "SUCCESS") return { open: false, note: "Your last deposit arrived. Its address is closed, so ask for a new one before you send more" };
  if (deposit.status === "QUEUED" || deposit.status === "PROCESSING") return { open: false, note: "Your deposit is on its way in. This can take a few minutes, so do not send it again" };
  if (deposit.status === "REFUNDED") return { open: false, note: "NEAR Intents sent your deposit back to the wallet it came from. Ask for a new address to try again" };
  if (deposit.status === "FAILED") return { open: false, note: "That deposit did not arrive and its address is closed. If you did pay it, look the payment up on BscScan before you send more" };
  if (deposit.status !== "PENDING_DEPOSIT") return { open: false, note: "NEAR Intents is still checking your deposit. Do not send to that address again" };
  const minimum = deposit.minAmount ? `At least ${formatEther(BigInt(deposit.minAmount))} BNB, on BNB Chain only` : "BNB on BNB Chain only";
  if (!deposit.expiresAt) return { open: true, note: minimum };
  const expires = new Date(deposit.expiresAt);
  if (expires.getTime() <= Date.now()) return { open: false, note: "That deposit address has expired. Send nothing to it" };
  return { open: true, note: `${minimum}, before ${expires.toLocaleString()}` };
}

/** One passkey, one signature: the agent, its rules and the keeper's permission. */
export async function createAgent(rpId: string, form: FormData, onSigned: () => void): Promise<void> {
  const { createPasskey, forgetPasskey, signWithPasskey } = await import("./passkey.ts");
  const passkey = await createPasskey(rpId);
  let credential: unknown;
  try {
    const { options } = await api<{ options: PublicKeyCredentialRequestOptionsJSON }>("/api/setup", {
      credentialId: passkey.id,
      publicKey: passkey.publicKey,
      wallets: String(form.get("wallets")).split(/\s+/).filter(Boolean),
      returnAddress: String(form.get("returnAddress")).trim(),
    });
    credential = await signWithPasskey(options);
  } catch (error) {
    // Nothing is signed yet, so this passkey can never own an agent.
    await forgetPasskey(rpId, passkey.id);
    throw error;
  }
  onSigned();
  await api("/api/setup/submit", { credential });
}
