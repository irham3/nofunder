import assert from "node:assert/strict";
import { test } from "node:test";
import { createAgentApi } from "@near-intents-agent-api/sdk";
import { buildPolicy } from "../src/core/policy.ts";
import { prepareAgent } from "../src/server/agent-api.ts";
import { A, B } from "./fakes.ts";

test("refuses to offer a signature when the API swaps in another destination", async () => {
  const api = createAgentApi({ apiKey: "test" });
  api.generateIntent = (async (request: { owner: unknown }) => ({
    signer: request.owner,
    preview: { policy: buildPolicy([B]) },
  })) as unknown as typeof api.generateIntent;
  const owner = { credentialId: "id", publicKey: "key", rpId: "localhost", origin: "http://localhost:4173" };
  await assert.rejects(prepareAgent(api, owner, [A]), /changed the rules/);
});
