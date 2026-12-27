import { AgentApiError } from "@near-intents-agent-api/sdk";

/** Something the owner can act on. Its message is shown on the page as it is. */
export class BadRequest extends Error {}

/** The partner key itself was turned down, whatever the request was. Other 401s are about signatures. */
export function isKeyRefusal(error: unknown): boolean {
  if (!(error instanceof AgentApiError)) return false;
  return error.code === "invalid_api_key" || error.code === "api_key_retired" || (error.status === 401 && !error.layer);
}

/** Refusals that come as a throttle or an outage, yet are recorded: the same key only ever repeats them. */
const RECORDED = new Set(["spend_price_unavailable", "policy_usage_unavailable", "provider_rate_limited"]);
/** Codes about earlier work under the same key, which may have been paid. */
const EARLIER = new Set(["idempotency_conflict", "intent_generation_recovery_required", "operation_not_recoverable", "operation_not_pending"]);

/** An API error document (not a proxy page) rejecting the request for good. */
export function isRefusal(error: unknown): error is AgentApiError {
  if (!(error instanceof AgentApiError) || !error.layer || error.retryable) return false;
  if (RECORDED.has(error.code)) return true;
  if (error.status === 429 || error.code === "idempotency_in_progress") return false;
  return error.status >= 400 && error.status < 500;
}

/** The refusal says nothing about the payment itself, so an earlier try with the same key may have been paid. */
export function isAboutSomethingElse(error: AgentApiError): boolean {
  return error.layer === "auth" || error.layer === "grant" || EARLIER.has(error.code);
}

const REASONS: Record<string, string> = {
  insufficient_balance: "Your private balance is too low for this payment. Deposit more, then turn the keeper on again",
  spend_budget_exceeded: "This payment would pass the daily limit you signed. Turn the keeper on again tomorrow",
  policy_limit_exceeded: "This payment would pass the daily limit you signed. Turn the keeper on again tomorrow",
  policy_action_limit_exceeded: "This payment would pass the hourly limit you signed. Turn the keeper on again in an hour",
  above_max_amount_in: "The route fee is above the 5% your rules allow right now. Turn the keeper on again later",
  route_unavailable: "NEAR Intents has no route for this payment right now. Turn the keeper on again later",
  spend_price_unavailable: "NEAR Intents has no fresh BNB price right now. Turn the keeper on again in a few minutes",
  policy_usage_unavailable: "NEAR Intents cannot read your limits right now. Turn the keeper on again in a few minutes",
  provider_rate_limited: "NEAR Intents is too busy right now. Turn the keeper on again in a few minutes",
  grant_expired: "The keeper's permission has ended. It lasts 90 days and cannot be renewed",
  agent_grant_required: "NEAR Intents no longer accepts the keeper's permission",
};

/** Why a payment was refused, in words. Only for refusals that sent nothing. */
export function refusalText(error: AgentApiError): string {
  const reason = REASONS[error.code] ?? (isKeyRefusal(error) ? "NEAR Intents does not accept your partner key any more" : `NEAR Intents refused the payment (${error.code})`);
  return `Nothing was sent. ${reason}`;
}
