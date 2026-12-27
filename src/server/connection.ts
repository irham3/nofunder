import { AgentApiError, type AgentApi } from "@near-intents-agent-api/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BadRequest, isKeyRefusal, isRefusal } from "./errors.ts";

/** The partner account the keeper works through. Without one it can only show the setup. */
export interface Connection {
  api(): AgentApi | null;
  /** Checks a partner key with NEAR Intents and keeps it for the next start. With an agent, the key must reach that agent. */
  connect(key: string, agentId?: string): Promise<void>;
}

interface ConnectionDeps {
  open: (apiKey: string) => AgentApi;
  /** Where a key typed into the page is kept, readable by this user only. */
  path: string;
  /** A key from the environment wins over the saved one. */
  fromEnv?: string;
}

function saved(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8").trim() || undefined;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

async function accepts(api: AgentApi): Promise<boolean> {
  try {
    await api.whoami();
    return true;
  } catch (error) {
    if (isKeyRefusal(error)) return false;
    throw error;
  }
}

/** An agent belongs to the partner account that made it. A key from another account would lose sight of the balance. */
async function reaches(api: AgentApi, agentId: string): Promise<void> {
  try {
    await api.getBalances(agentId);
  } catch (error) {
    if (!(error instanceof AgentApiError) || (error.status !== 403 && error.status !== 404)) throw error;
    throw new BadRequest("This key belongs to another partner account, which cannot reach your balance. Make the new key in the account you used first");
  }
}

export function createConnection({ open, path, fromEnv }: ConnectionDeps): Connection {
  const first = fromEnv || saved(path);
  let api = first ? open(first) : null;
  return {
    api: () => api,
    async connect(key, agentId) {
      // A working key stays. Only one that NEAR refuses, because it was revoked or ran out, makes room for the next.
      if (api && (await accepts(api))) return;
      if (fromEnv) throw new BadRequest("This key comes from NEAR_INTENTS_AGENT_API_KEY. Change it there, then start Nofunder again");
      if (!/^[\x21-\x7e]{8,512}$/.test(key)) throw new BadRequest("That does not look like a partner key. Copy it again from the partner portal");
      const next = open(key);
      try {
        await next.whoami();
      } catch (error) {
        if (isKeyRefusal(error) || isRefusal(error)) throw new BadRequest("NEAR Intents does not accept this key. Copy it again from the partner portal");
        throw error;
      }
      if (agentId) await reaches(next, agentId);
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(path, key, { mode: 0o600 });
      api = next;
    },
  };
}
