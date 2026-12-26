import assert from "node:assert/strict";
import test from "node:test";
import { DAILY_DROPS, DROP, MAX_SPEND, parseWallets } from "../src/core/policy.ts";
import { EXAMPLE_WALLETS, judge, rehearse, STRANGER } from "../web/rehearsal.ts";

test("the rehearsal fuels each wallet once and never at minute zero", () => {
  const wallets = parseWallets(["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"]);
  const { drops, stopped } = rehearse(wallets, () => 0.5);
  assert.deepEqual(drops.map((d) => d.wallet).sort(), [...wallets].sort());
  assert.ok(drops.every((d) => d.at >= 20 * 60_000));
  assert.equal(stopped, "every wallet has gas");
});

test("the rules bench names the signed rule a payment breaks", () => {
  const to = EXAMPLE_WALLETS[1] ?? STRANGER;
  const broken = (change: object): string | null => judge({ to, amount: DROP, spentToday: 0n, ...change }).broken;
  assert.equal(broken({}), null);
  assert.equal(broken({ to: STRANGER }), "list");
  assert.equal(broken({ amount: DROP * 5n }), "each");
  assert.equal(broken({ spentToday: MAX_SPEND * BigInt(DAILY_DROPS - 1) }), null);
  assert.equal(broken({ spentToday: MAX_SPEND * BigInt(DAILY_DROPS) }), "daily");
});
