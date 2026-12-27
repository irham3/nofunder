import type { Address } from "viem";
import { formatEther, parseEther } from "viem/utils";
import { delayMs, parseDelayRange, planDrop, type Plan } from "../src/core/planner.ts";
import { BNB, buildPolicy, CHAIN, DROP, MAX_SPEND } from "../src/core/policy.ts";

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

/** Plays the real planner against a simulated clock. Wallets start empty unless `start` gives their balances. */
export function rehearse(wallets: readonly Address[], random: () => number, deposit = parseEther("0.01"), start: ReadonlyMap<Address, bigint> = new Map()): Rehearsal {
  const balances = wallets.map((address) => ({ address, wei: start.get(address) ?? 0n }));
  const drops: Drop[] = [];
  let available = deposit;
  // Never straight after the deposit: the first drop waits too.
  let now = delayMs(DELAYS, random);
  for (;;) {
    const plan = planDrop({ balances, now, nextAllowedAt: now, available, dropTimes: drops.map((d) => d.at), random });
    if (plan.kind === "wait") return { drops, stopped: REASONS[plan.reason] };
    for (const balance of balances) if (balance.address === plan.wallet) balance.wei += DROP;
    // The ceiling is assumed spent; the real route fee is lower.
    available -= MAX_SPEND;
    drops.push({ at: now, wallet: plan.wallet, left: available });
    now += delayMs(DELAYS, random);
  }
}

/** Random numbers that repeat, for pictures that must look the same for everyone. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 48_271) % 2_147_483_647) / 2_147_483_647;
}

/** One night of the real planner with wallets A, B and C, used by both pictures of the station. `index` is the wallet's place. */
export const EXAMPLE_NIGHT: readonly { index: number; at: number }[] = rehearse(EXAMPLE_WALLETS.slice(0, 3), seeded(9851)).drops.map(
  ({ wallet, at }) => ({ index: EXAMPLE_WALLETS.indexOf(wallet), at }),
);

export const clock = (ms: number): string => {
  const minutes = Math.round(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes}m` : `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
};

export interface Attempt {
  amount: bigint;
  to: Address;
  spentToday: bigint;
}
const LISTED = EXAMPLE_WALLETS.slice(0, 3);
/** The document the visitor tries to break, the same shape as the one a passkey signs. */
export const EXAMPLE_POLICY = buildPolicy(LISTED);
export const STRANGER: Address = "0x9999999999999999999999999999999999999999";
export type Rule = "list" | "each" | "daily";

/** Reads the answer from the policy, the same document NEAR enforces. */
export function judge({ to, amount, spentToday }: Attempt): { broken: Rule | null; limit: string } {
  const { destinations, limits } = EXAMPLE_POLICY;
  const listed =
    destinations.mode === "only" && destinations.list.some((d) => "chain" in d && d.chain === CHAIN && d.address === to.toLowerCase());
  const each = BigInt(limits.per_transaction?.[BNB] ?? "0");
  const daily = BigInt(limits.daily?.[BNB] ?? "0");
  if (!listed) return { broken: "list", limit: "Only the wallets you listed can be paid" };
  if (amount > each) return { broken: "each", limit: `Up to ${formatEther(each)} BNB per drop` };
  if (spentToday + amount > daily) return { broken: "daily", limit: `Up to ${formatEther(daily)} BNB a day` };
  return { broken: null, limit: "Wallet B is on the list and the amount fits both limits" };
}
