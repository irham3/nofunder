import { AgentApiError, type AgentApi } from "@near-intents-agent-api/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BadRequest } from "./app.ts";

/** The partner account the keeper works through. Without one it can only show the setup. */
export interface Connection {
  api(): AgentApi | null;
  /** Checks a partner key with NEAR Intents and keeps it for the next start. */
  connect(key: string): Promise<void>;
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

export function createConnection({ open, path, fromEnv }: ConnectionDeps): Connection {
  const first = fromEnv || saved(path);
  let api = first ? open(first) : null;
  return {
    api: () => api,
    async connect(key) {
      // The agent belongs to the key that made it, so a second key would lose sight of its balance.
      if (api) throw new BadRequest("a partner key is already set");
      if (!/^[\x21-\x7e]{8,512}$/.test(key)) throw new BadRequest("that does not look like a partner key");
      const next = open(key);
      try {
        await next.whoami();
      } catch (error) {
        const refused = error instanceof AgentApiError && (error.status === 401 || error.status === 403);
        if (refused) throw new BadRequest("NEAR Intents does not accept this key. Copy it again from the partner portal");
        throw error;
      }
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(path, key, { mode: 0o600 });
      api = next;
    },
  };
}
