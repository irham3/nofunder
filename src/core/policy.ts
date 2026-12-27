import type { Policy } from "@near-intents-agent-api/sdk";
import { getAddress, isAddress, parseEther, type Address } from "viem";

export const BNB = "nep141:bnb.omdep.near";
export const CHAIN = "bsc";
export const MAX_WALLETS = 5;
/** Every wallet receives the same amount, so one drop looks like the next. */
export const DROP = parseEther("0.002");
export const REFILL_BELOW = parseEther("0.0005");
/** Ceiling for one exact-output withdrawal: the drop plus 5% for the route fee. */
export const MAX_SPEND = (DROP * 105n) / 100n;
export const DAILY_DROPS = 6;

export function parseAddress(value: unknown): Address {
  if (typeof value !== "string" || !isAddress(value.trim())) {
    const text = String(value).trim();
    // An address in mixed case carries a checksum, so one wrong letter is caught here.
    const typo = isAddress(text.toLowerCase());
    throw new RangeError(typo ? `A letter in this address is wrong: ${text}. Copy it again from your wallet` : `Not a BNB Chain address: ${text}`);
  }
  return getAddress(value.trim());
}

export function parseWallets(value: unknown): Address[] {
  if (!Array.isArray(value)) throw new RangeError("wallets must be a list");
  const wallets = [...new Set(value.map(parseAddress))];
  if (wallets.length < 1 || wallets.length > MAX_WALLETS) {
    throw new RangeError(`List 1 to ${MAX_WALLETS} wallets`);
  }
  return wallets;
}

/** The rules the owner signs: BNB only, to the listed addresses only, in drop-sized pieces. */
export function buildPolicy(destinations: readonly Address[]): Policy {
  return {
    frozen: false,
    actions: ["withdraw"],
    confidential: true,
    owner_approval: false,
    assets: [BNB],
    limits: {
      per_transaction: { [BNB]: MAX_SPEND.toString() },
      daily: { [BNB]: (MAX_SPEND * BigInt(DAILY_DROPS)).toString() },
    },
    max_actions_per_hour: DAILY_DROPS,
    destinations: {
      mode: "only",
      list: destinations.map((address) => ({
        action: "withdraw",
        chain: CHAIN,
        address: address.toLowerCase(),
        memo: null,
      })),
    },
    budget: { daily_usd: "20", weekly_usd: null, monthly_usd: null },
    timelock_ms: 0,
  };
}
