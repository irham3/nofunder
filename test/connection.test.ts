import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AgentApiError, createAgentApi } from "@near-intents-agent-api/sdk";
import { createConnection } from "../src/server/connection.ts";

test("a partner key is kept only after NEAR Intents accepts it, for this user only", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "nofunder-")), "home", "partner-key");
  const open = (apiKey: string) => {
    const api = createAgentApi({ apiKey });
    api.whoami = async () => {
      if (apiKey === "refused-key") throw new AgentApiError(401, undefined);
      return {} as Awaited<ReturnType<typeof api.whoami>>;
    };
    return api;
  };
  const connection = createConnection({ open, path });
  await assert.rejects(connection.connect("refused-key"), /does not accept/);
  assert.equal(connection.api(), null);
  assert.ok(!existsSync(path));

  await connection.connect("accepted-key");
  assert.equal(readFileSync(path, "utf8"), "accepted-key");
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.ok(createConnection({ open, path }).api());
  await assert.rejects(connection.connect("another-key"), /already set/);
});
