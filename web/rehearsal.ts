import type { Address } from "viem";
import { formatEther, parseEther } from "viem/utils";
import { delayMs, parseDelayRange, planDrop, type Plan } from "../src/core/planner.ts";
import { BNB, buildPolicy, CHAIN, DAILY_DROPS, DROP, MAX_SPEND } from "../src/core/policy.ts";

const DELAYS = parseDelayRange("20-90");
const REASONS: Record<Extract<Plan, { kind: "wait" }>["reason"], string> = {
  delay: "it is still waiting",
  "daily-cap": "the daily limit is reached",
  "all-fuelled": "every wallet has gas",
  "low-balance": "the balance is too low for another drop",
};

export const EXAMPLE_WALLETS: readonly Address[] = [
  "0x1111111111111111111111111111111111111111",
  "0x2222222222222222222222222222222222222222",
  "0x3333333333333333333333333333333333333333",
  "0x4444444444444444444444444444444444444444",
  "0x5555555555555555555555555555555555555555",
];
export const LETTERS = ["A", "B", "C", "D", "E"] as const;
export const short = (address: string): string => `${address.slice(0, 5)}…${address.slice(-3)}`;
export const toBnb = (wei: bigint): number => Number(formatEther(wei));

export interface Drop {
  at: number;
  wallet: Address;
  left: bigint;
}
export interface Rehearsal {
  drops: Drop[];
  stopped: string;
}

/** Plays the real planner against a simulated clock, starting from empty wallets. */
export function rehearse(wallets: readonly Address[], random: () => number, deposit = parseEther("0.01")): Rehearsal {
  const balances = wallets.map((address) => ({ address, wei: 0n }));
  const drops: Drop[] = [];
  let available = deposit;
  // Never straight after the deposit: the first drop waits too.
  let now = delayMs(DELAYS, random);
  for (;;) {
    const plan = planDrop({ balances, now, nextAllowedAt: now, available, dropTimes: drops.map((d) => d.at), random });
    if (plan.kind === "wait") return { drops, stopped: REASONS[plan.reason] };
    for (const balance of balances) if (balance.address === plan.wallet) balance.wei = DROP;
    // The ceiling is assumed spent; the real route fee is lower.
    available -= MAX_SPEND;
    drops.push({ at: now, wallet: plan.wallet, left: available });
    now += delayMs(DELAYS, random);
  }
}

export const clock = (ms: number): string => {
  const minutes = Math.round(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes}m` : `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
};

export interface Attempt {
  label: string;
  amount: bigint;
  to: Address;
  spentToday: bigint;
}
const LISTED = EXAMPLE_WALLETS.slice(0, 3);
const WALLET_B: Address = "0x2222222222222222222222222222222222222222";
export const ATTEMPTS: readonly Attempt[] = [
  { label: "0.002 BNB to wallet B", amount: DROP, to: WALLET_B, spentToday: 0n },
  { label: "0.01 BNB in one go", amount: parseEther("0.01"), to: WALLET_B, spentToday: 0n },
  { label: "A wallet you never listed", amount: DROP, to: "0x9999999999999999999999999999999999999999", spentToday: 0n },
  { label: "A seventh drop today", amount: DROP, to: WALLET_B, spentToday: MAX_SPEND * BigInt(DAILY_DROPS) },
];

/** Reads the answer from the policy the owner signs, the same document NEAR enforces. */
export function judge({ to, amount, spentToday }: Attempt): { ok: boolean; rule: string } {
  const { destinations, limits } = buildPolicy(LISTED);
  const listed =
    destinations.mode === "only" && destinations.list.some((d) => "chain" in d && d.chain === CHAIN && d.address === to.toLowerCase());
  const each = BigInt(limits.per_transaction?.[BNB] ?? "0");
  const daily = BigInt(limits.daily?.[BNB] ?? "0");
  if (!listed) return { ok: false, rule: "Only wallets you listed" };
  if (amount > each) return { ok: false, rule: `Up to ${formatEther(each)} BNB each` };
  if (spentToday + amount > daily) return { ok: false, rule: `Up to ${formatEther(daily)} BNB a day` };
  return { ok: true, rule: "Within every rule" };
}
