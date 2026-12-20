import type { Address } from "viem";
import { DAILY_DROPS, MAX_SPEND, REFILL_BELOW } from "./policy.ts";

export interface PlanInput {
  balances: readonly { address: Address; wei: bigint }[];
  now: number;
  nextAllowedAt: number;
  available: bigint;
  dropTimes: readonly number[];
  /** Uniform number in [0, 1). */
  random: () => number;
}

export type Plan =
  | { kind: "drop"; wallet: Address }
  | { kind: "wait"; reason: "delay" | "daily-cap" | "all-fuelled" | "low-balance" };

const DAY = 86_400_000;

export function planDrop(input: PlanInput): Plan {
  if (input.now < input.nextAllowedAt) return { kind: "wait", reason: "delay" };
  if (input.dropTimes.filter((at) => at > input.now - DAY).length >= DAILY_DROPS) {
    return { kind: "wait", reason: "daily-cap" };
  }
  const empty = input.balances.filter((b) => b.wei < REFILL_BELOW);
  // Random order, so the drop sequence does not mirror the order the wallets were listed in.
  const chosen = empty[Math.floor(input.random() * empty.length)];
  if (!chosen) return { kind: "wait", reason: "all-fuelled" };
  if (input.available < MAX_SPEND) return { kind: "wait", reason: "low-balance" };
  return { kind: "drop", wallet: chosen.address };
}

export interface DelayRange {
  minMinutes: number;
  maxMinutes: number;
}

export function parseDelayRange(value: string): DelayRange {
  const match = /^(\d+)-(\d+)$/.exec(value);
  const minMinutes = Number(match?.[1]);
  const maxMinutes = Number(match?.[2]);
  if (!match || minMinutes < 1 || maxMinutes < minMinutes) {
    throw new RangeError(`DELAY_MINUTES must look like 20-90, got ${value}`);
  }
  return { minMinutes, maxMinutes };
}

export function delayMs(range: DelayRange, random: () => number): number {
  const minutes = range.minMinutes + random() * (range.maxMinutes - range.minMinutes);
  return Math.round(minutes * 60_000);
}
