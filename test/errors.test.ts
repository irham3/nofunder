import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentApiError, type ErrorDocument } from "@near-intents-agent-api/sdk";
import { isAboutSomethingElse, isRefusal } from "../src/server/errors.ts";

function failure(status: number, code: string, layer: string, retryable?: boolean): AgentApiError {
  const document = { errors: [{ status: String(status), code, layer, title: code, meta: { retryable } }] };
  return new AgentApiError(status, document as unknown as ErrorDocument);
}

test("only a refusal NEAR recorded frees a payment for a new key", () => {
  assert.ok(isRefusal(failure(409, "above_max_amount_in", "provider")));
  assert.ok(isRefusal(failure(503, "spend_price_unavailable", "budget")));
  assert.ok(isRefusal(failure(429, "provider_rate_limited", "provider")));
  assert.ok(!isRefusal(failure(429, "provider_rate_limited", "provider", true)));
  assert.ok(!isRefusal(failure(500, "internal_error", "api", true)));
  assert.ok(isAboutSomethingElse(failure(409, "idempotency_conflict", "request")));
});
