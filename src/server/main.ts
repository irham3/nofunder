import { randomInt } from "node:crypto";
import { createAgentApi } from "@near-intents-agent-api/sdk";
import { parseDelayRange } from "../core/planner.ts";
import { bscBalance, keeperPort, newKey } from "./agent-api.ts";
import { createApp } from "./app.ts";
import { createHttpServer } from "./http.ts";
import { tick } from "./keeper.ts";
import { fileStore } from "./store.ts";

const port = Number(process.env.PORT ?? 4173);
// "localhost", not an IP: passkeys need a domain as their relying party id.
const origin = `http://localhost:${port}`;
const apiKey = process.env.NEAR_INTENTS_AGENT_API_KEY;
const api = apiKey ? createAgentApi({ apiKey }) : null;
const walletWei = bscBalance(process.env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org");
const delay = parseDelayRange(process.env.DELAY_MINUTES ?? "20-90");
const store = fileStore(".nofunder/state.json");

createHttpServer(createApp({ api, store, walletWei, origin }), origin, "dist").listen(port, "127.0.0.1", () => {
  console.log(`Nofunder on ${origin}${api ? "" : " (no API key: read-only)"}`);
});

if (api) {
  const deps = {
    port: keeperPort(api, walletWei),
    store,
    delay,
    now: Date.now,
    random: () => randomInt(1_000_000) / 1_000_000,
    newKey,
  };
  const loop = async (): Promise<void> => {
    try {
      await tick(deps);
    } catch (error) {
      console.error("keeper:", error instanceof Error ? error.message : error);
    }
    setTimeout(loop, 30_000);
  };
  void loop();
}
