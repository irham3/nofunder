import { spawn } from "node:child_process";
import { randomInt } from "node:crypto";
import { join } from "node:path";
import { createAgentApi } from "@near-intents-agent-api/sdk";
import { parseDelayRange } from "../core/planner.ts";
import { bscBalance, keeperPort, newKey } from "./agent-api.ts";
import { createApp } from "./app.ts";
import { createConnection } from "./connection.ts";
import { createHttpServer } from "./http.ts";
import { claim, otherKeeper } from "./instance.ts";
import { tick } from "./keeper.ts";
import { fileStore } from "./store.ts";

const port = Number(process.env.PORT ?? 4173);
// "localhost", not an IP: passkeys need a domain as their relying party id.
const origin = `http://localhost:${port}`;
const home = process.env.NOFUNDER_HOME ?? ".nofunder";
const connection = createConnection({
  open: (apiKey) => createAgentApi({ apiKey }),
  path: join(home, "partner-key"),
  fromEnv: process.env.NEAR_INTENTS_AGENT_API_KEY,
});
const walletWei = bscBalance(process.env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org");
const delay = parseDelayRange(process.env.DELAY_MINUTES ?? "20-90");
const store = fileStore(join(home, "state.json"));

const OPENERS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "/usr/bin/open",
  // Windows looks in the current folder first, so a bare name could start someone else's file.
  win32: join(process.env.SystemRoot ?? "C:\\Windows", "explorer.exe"),
};

function openBrowser(): void {
  const command = OPENERS[process.platform] ?? "xdg-open";
  // Without a desktop there is no browser to open, and the address is already printed.
  spawn(command, [origin], { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
}

const instance = join(home, "address");
const other = await otherKeeper(instance, origin);
if (other) {
  console.error(`Nofunder already runs at ${other}. Open that page, or stop it there first`);
  process.exit(1);
}

const server = createHttpServer(createApp({ connection, store, walletWei, origin }), origin, process.env.NOFUNDER_PAGE ?? "dist-keeper");
server.on("error", (error: NodeJS.ErrnoException) => {
  const taken = error.code === "EADDRINUSE";
  console.error(taken ? `Port ${port} is in use. If the keeper already runs, open ${origin}. Otherwise start it with PORT=4180` : error.message);
  process.exit(1);
});
server.listen(port, "127.0.0.1", () => {
  claim(instance, origin);
  console.log(`Nofunder runs at ${origin}\nLeave this window open: the keeper stops when it closes. Press Ctrl+C to stop`);
  if (process.env.NOFUNDER_OPEN === "1") openBrowser();
});

const loop = async (): Promise<void> => {
  const api = connection.api();
  try {
    if (api) await tick({ port: keeperPort(api, walletWei), store, delay, now: Date.now, random: () => randomInt(1_000_000) / 1_000_000, newKey });
  } catch (error) {
    console.error("keeper:", error instanceof Error ? error.message : error);
  }
  setTimeout(loop, 30_000);
};
server.once("listening", () => void loop());
