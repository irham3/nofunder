import assert from "node:assert/strict";
import { test } from "node:test";
import { planDrop, type PlanInput } from "../src/core/planner.ts";
import { BNB, buildPolicy, DAILY_DROPS, DROP, MAX_SPEND, MAX_WALLETS, parseWallets, REFILL_BELOW } from "../src/core/policy.ts";
import { A, B } from "./fakes.ts";

const input: PlanInput = {
  balances: [
    { address: A, wei: REFILL_BELOW },
    { address: B, wei: 0n },
  ],
  now: 100_000_000,
  nextAllowedAt: 0,
  available: MAX_SPEND,
  dropTimes: [],
  random: () => 0.99,
};

test("only wallets under the threshold are fuelled", () => {
  assert.deepEqual(planDrop(input), { kind: "drop", wallet: B });
});

test("daily cap and low balance block a drop", () => {
  const dropTimes = Array.from({ length: DAILY_DROPS }, () => input.now - 1);
  assert.deepEqual(planDrop({ ...input, dropTimes }), { kind: "wait", reason: "daily-cap" });
  assert.deepEqual(planDrop({ ...input, available: DROP }), { kind: "wait", reason: "low-balance" });
});

test("policy can only pay the listed wallets, in BNB, one drop at a time", () => {
  const policy = buildPolicy([A]);
  assert.deepEqual(policy.actions, ["withdraw"]);
  assert.deepEqual(policy.assets, [BNB]);
  assert.equal(policy.destinations.mode, "only");
  assert.equal(policy.destinations.list.length, 1);
  assert.equal(policy.limits.per_transaction?.[BNB], MAX_SPEND.toString());
});

test("wallet list rejects bad input and too many entries", () => {
  assert.throws(() => parseWallets(["0x123"]), RangeError);
  assert.throws(() => parseWallets([]), RangeError);
  const many = Array.from({ length: MAX_WALLETS + 1 }, (_, i) => `0x${String(i + 1).repeat(40)}`);
  assert.throws(() => parseWallets(many), RangeError);
  assert.equal(parseWallets([A, A]).length, 1);
});
