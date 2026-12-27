import assert from "node:assert/strict";
import test from "node:test";
import { NODES, readWallets } from "../web/chain.ts";
import { EXAMPLE_WALLETS } from "../web/rehearsal.ts";

const wallets = EXAMPLE_WALLETS.slice(0, 2);

test("the planner asks the second node when the first fails, and matches answers by id", async (t) => {
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (node: string) => {
    asked.push(node);
    if (asked.length === 1) throw new TypeError("fetch failed");
    return Response.json([[4, "0x3"], [3, "0xff"], [2, "0x0"], [1, "0x0"], [0, "0x10"]].map(([id, result]) => ({ id, result })));
  });
  const { block, wallets: read } = await readWallets(wallets);
  assert.deepEqual(asked, NODES);
  assert.equal(block, 16);
  assert.deepEqual([...read.values()], [{ wei: 0n, sent: 0 }, { wei: 255n, sent: 3 }]);
});

test("an answer without a balance is an error, never an empty wallet", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json([{ id: 0, result: "0x10" }, { id: 1, error: { message: "rate limited" } }]));
  await assert.rejects(readWallets(wallets), /No BNB Chain node answered/);
});
