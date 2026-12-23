import assert from "node:assert/strict";
import { test } from "node:test";
import { Refused, tick } from "../src/server/keeper.ts";
import { A, deps, memoryStore } from "./fakes.ts";

test("drops once to an empty wallet, logs it and starts a delay", async () => {
  const store = memoryStore({});
  const run = deps(store);
  assert.deepEqual(await tick(run), { kind: "drop", wallet: A });
  const state = store.read();
  assert.equal(state.drops.length, 1);
  assert.equal(state.drops[0]?.txHash, "0xpaid");
  assert.equal(state.pending, undefined);
  assert.equal(state.nextAllowedAt, 1_000_000 + 600_000);
  assert.deepEqual(await tick(run), { kind: "wait", reason: "delay" });
});

test("a lost response is retried with the same key, never a second one", async () => {
  const store = memoryStore({});
  const keys: string[] = [];
  let online = false;
  const run = deps(store, {
    withdraw: async ({ key }) => {
      keys.push(key);
      if (!online) throw new Error("socket hang up");
      return "op-1";
    },
  });
  let next = 0;
  run.newKey = () => `key-${++next}`;
  await assert.rejects(tick(run));
  online = true;
  await tick(run);
  assert.deepEqual(keys, ["key-1", "key-1"]);
  assert.equal(store.read().drops.length, 1);
});

test("a refusal stops the keeper instead of looping", async () => {
  const store = memoryStore({});
  const run = deps(store, {
    withdraw: async () => {
      throw new Refused("policy_destination_denied");
    },
  });
  await tick(run);
  const state = store.read();
  assert.equal(state.running, false);
  assert.equal(state.pending, undefined);
  assert.equal(state.lastError, "policy_destination_denied");
});

test("a finished deposit holds drops back before the first one", async () => {
  const store = memoryStore({
    deposit: { correlationId: "op-d", address: "0x3", minAmount: null, expiresAt: null, status: "PENDING_DEPOSIT" },
  });
  assert.deepEqual(await tick(deps(store)), { kind: "wait", reason: "delay" });
});

test("a late payment to a replaced address holds drops back too", async () => {
  const store = memoryStore({ replacedDeposits: ["op-old"] });
  assert.deepEqual(await tick(deps(store)), { kind: "wait", reason: "delay" });
  assert.deepEqual(store.read().replacedDeposits, []);
});

test("a late status for an old deposit does not replace the new one", async () => {
  const old = { correlationId: "op-old", address: "0x3", minAmount: null, expiresAt: null, status: "UNCERTAIN" };
  const store = memoryStore({ deposit: old, running: false });
  const run = deps(store, {
    status: async () => {
      store.write({ ...store.read(), deposit: { ...old, correlationId: "op-new", status: "PENDING_DEPOSIT" } });
      return { status: "SUCCESS" };
    },
  });
  await tick(run);
  assert.equal(store.read().deposit?.correlationId, "op-new");
});
