import { createAgentApi } from "@near-intents-agent-api/sdk";
import { formatEther } from "viem";
import { BNB, DROP } from "../core/policy.ts";

// Read-only checks. Nothing here creates, signs or moves anything.
const EXAMPLE = "0x2527D02599Ba641c19FEa793cD0F167589a0f10D";
const apiKey = process.env.NEAR_INTENTS_AGENT_API_KEY;
const api = createAgentApi({ apiKey: apiKey ?? "none" });

const network = await api.getNetwork();
console.log(`network: ${network.network}, status: ${network.status.overall}`);
console.log(`passkey owners: ${network.supported_owner_types.includes("passkey") ? "yes" : "NO"}`);
const tokens = await api.getTokens();
console.log(`BNB listed: ${tokens.some((t) => t.asset_id === BNB) ? "yes" : "NO"}`);

const response = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    dry: true,
    swapType: "EXACT_OUTPUT",
    slippageTolerance: 100,
    originAsset: BNB,
    depositType: "ORIGIN_CHAIN",
    destinationAsset: BNB,
    amount: DROP.toString(),
    refundTo: EXAMPLE,
    refundType: "ORIGIN_CHAIN",
    recipient: EXAMPLE,
    recipientType: "DESTINATION_CHAIN",
    deadline: new Date(Date.now() + 3_600_000).toISOString(),
  }),
});
const { quote } = (await response.json()) as { quote?: { amountIn: string } };
console.log(
  quote
    ? `public dry quote: ${formatEther(DROP)} BNB out costs ${formatEther(BigInt(quote.amountIn))} BNB in`
    : `public dry quote failed: HTTP ${response.status}`,
);

if (apiKey) console.log("api key: accepted", Object.keys(await api.whoami()).join(","));
else console.log("api key: not set");
