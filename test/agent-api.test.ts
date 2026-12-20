import assert from "node:assert/strict";
import { test } from "node:test";
import { createAgentApi, createGrantCredential } from "@near-intents-agent-api/sdk";
import { buildPolicy } from "../src/core/policy.ts";
import { keeperPort, prepareAgent } from "../src/server/agent-api.ts";
import { Refused } from "../src/server/keeper.ts";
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

test("only a final rejection from the API lets the keeper drop the idempotency key", async () => {
  const refused = async (status: number, error: object): Promise<boolean> => {
    const reply = async () => new Response(JSON.stringify({ errors: [{ title: "no", ...error }] }), { status });
    const port = keeperPort(createAgentApi({ apiKey: "test", fetch: reply }), async () => 0n);
    const thrown: unknown = await port
      .withdraw({ agentId: "a", grantToken: createGrantCredential().token, wallet: A, key: "k" })
      .catch((reason: unknown) => reason);
    return thrown instanceof Refused;
  };
  assert.equal(await refused(403, { code: "policy_denied", layer: "policy" }), true);
  assert.equal(await refused(409, { code: "busy", layer: "api", meta: { retryable: true } }), false);
  assert.equal(await refused(408, {}), false);
});
