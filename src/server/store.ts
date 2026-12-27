import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Address } from "viem";
import { BadRequest } from "./errors.ts";

export interface Drop {
  at: number;
  wallet: Address;
  status: string;
  correlationId: string;
  /** The payment on BNB Chain, once NEAR Intents reports it. */
  txHash?: string;
}

export interface Deposit {
  correlationId: string;
  address: string;
  minAmount: string | null;
  expiresAt: string | null;
  status: string;
}

/** An agent whose signature is on its way to NEAR. Kept so that a closed window cannot lose its permission. */
export interface Creating {
  correlationId: string;
  agentId: string;
  grantToken: string;
  wallets: Address[];
  returnAddress?: Address;
  at: number;
}

export interface State {
  wallets: Address[];
  returnAddress?: Address;
  agentId?: string;
  grantToken?: string;
  deposit?: Deposit;
  /** Expired addresses that were replaced: a late payment to one must still restart the drop clock. */
  replacedDeposits?: string[];
  nextAllowedAt: number;
  /** Written before the withdrawal is sent, so a crash retries with the same key. */
  pending?: {
    key: string;
    wallet: Address;
    correlationId?: string;
    /** Set before the first request, so a later refusal cannot be read as "nothing was sent". Missing in records from v0.1.0. */
    tried?: boolean;
    /** The last status that was not final. */
    status?: string;
  };
  creating?: Creating;
  drops: Drop[];
  running: boolean;
  lastError?: string;
}

export interface Store {
  read(): State;
  write(state: State): void;
}

const empty = (): State => ({ wallets: [], nextAllowedAt: 0, drops: [], running: false });

export function fileStore(path: string): Store {
  return {
    read() {
      try {
        // The file is only ever written by this process.
        return JSON.parse(readFileSync(path, "utf8")) as State;
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return empty();
        if (error instanceof SyntaxError) throw new BadRequest(`Nofunder cannot read its own record at ${path}, so it pays nothing. Restore that file from a backup`);
        throw error;
      }
    },
    write(state) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(`${path}.tmp`, JSON.stringify(state, null, 2), { mode: 0o600 });
      renameSync(`${path}.tmp`, path);
    },
  };
}
