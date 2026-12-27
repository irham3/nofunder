import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const PATIENCE_MS = 1500;

/**
 * Finds a keeper that already uses this folder on another port. Two of them would each pay an empty wallet.
 * The file outlives a crash, so the address in it is asked, not trusted.
 */
export async function otherKeeper(path: string, origin: string): Promise<string | null> {
  let address: string;
  try {
    address = readFileSync(path, "utf8").trim();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
  if (address === origin || !/^http:\/\/localhost:\d{1,5}$/.test(address)) return null;
  try {
    const response = await fetch(`${address}/api/alive`, { signal: AbortSignal.timeout(PATIENCE_MS) });
    return (await response.text()) === "nofunder" ? address : null;
  } catch {
    // Nothing answers there: that keeper is gone.
    return null;
  }
}

export function claim(path: string, origin: string): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, origin, { mode: 0o600 });
}
