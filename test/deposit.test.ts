import assert from "node:assert/strict";
import { test } from "node:test";
import { createAgentApi } from "@near-intents-agent-api/sdk";
import { createApp } from "../src/server/app.ts";
import { memoryStore } from "./fakes.ts";

const PAST = "2020-01-01T00:00:00Z";

/** Asks for an address while an old one is saved as unpaid; `live` is what the API says about the old one. */
async function requestAddress(expiresAt: string, live: string, status = "PENDING_DEPOSIT") {
  let created = 0;
  const api = createAgentApi({
    apiKey: "test",
    fetch: async (_url, init) =>
      Response.json(
        init?.method === "POST"
          ? {
              correlation_id: `op-new-${++created}`,
              type: "deposit",
              status: "PENDING_DEPOSIT",
              details: { action: "deposit", deposit_address: "0xnew" },
            }
          : { correlation_id: "op-old", type: "deposit", status: live, details: { action: "deposit" } },
      ),
  });
  const deposit = { correlationId: "op-old", address: "0xold", minAmount: null, expiresAt, status };
  const store = memoryStore({ deposit });
  const app = createApp({ connection: { api: () => api, connect: async () => undefined }, store, walletWei: async () => 0n, origin: "http://localhost:4173" });
  await Promise.all([app.post("/api/deposit", {}), app.post("/api/deposit", {})]);
  return store.read();
}

test("a deposit address is replaced only when it expired unpaid", async () => {
  assert.equal((await requestAddress("2999-01-01T00:00:00Z", "PENDING_DEPOSIT")).deposit?.address, "0xold");
  assert.equal((await requestAddress(PAST, "PROCESSING")).deposit?.address, "0xold");
  assert.equal((await requestAddress(PAST, "SUCCESS")).deposit?.address, "0xold");
  const replaced = await requestAddress(PAST, "PENDING_DEPOSIT");
  assert.equal(replaced.deposit?.address, "0xnew");
  assert.deepEqual(replaced.replacedDeposits, ["op-old"]);
  const unclear = await requestAddress(PAST, "UNCERTAIN", "UNCERTAIN");
  assert.deepEqual(unclear.replacedDeposits, ["op-old"]);
});
