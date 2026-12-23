import assert from "node:assert/strict";
import { test } from "node:test";
import { createAgentApi } from "@near-intents-agent-api/sdk";
import { createApp } from "../src/server/app.ts";
import { memoryStore } from "./fakes.ts";

test("an open deposit address is reused, an expired one is replaced", async () => {
  let created = 0;
  const api = createAgentApi({
    apiKey: "test",
    fetch: async () => {
      created++;
      return Response.json({
        correlation_id: "op-new",
        type: "deposit",
        status: "PENDING_DEPOSIT",
        details: { action: "deposit", deposit_address: "0xnew" },
      });
    },
  });
  const deposit = { correlationId: "op-old", address: "0xold", minAmount: null, status: "PENDING_DEPOSIT" };
  const addressFor = async (expiresAt: string) => {
    const store = memoryStore({ deposit: { ...deposit, expiresAt } });
    const app = createApp({ api, store, walletWei: async () => 0n, origin: "http://localhost:4173" });
    await app.post("/api/deposit", {});
    return store.read().deposit?.address;
  };
  assert.equal(await addressFor("2999-01-01T00:00:00Z"), "0xold");
  assert.equal(created, 0);
  assert.equal(await addressFor("2020-01-01T00:00:00Z"), "0xnew");
});
