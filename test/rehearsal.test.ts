import assert from "node:assert/strict";
import test from "node:test";
import { parseWallets } from "../src/core/policy.ts";
import { rehearse } from "../web/rehearsal.ts";

test("the rehearsal fuels each wallet once and never at minute zero", () => {
  const wallets = parseWallets(["0x1111111111111111111111111111111111111111", "0x2222222222222222222222222222222222222222"]);
  const { drops, stopped } = rehearse(wallets, () => 0.5);
  assert.deepEqual(drops.map((d) => d.wallet).sort(), [...wallets].sort());
  assert.ok(drops.every((d) => d.at >= 20 * 60_000));
  assert.equal(stopped, "every wallet has gas");
});
