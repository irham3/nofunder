import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AgentApiError, createAgentApi } from "@near-intents-agent-api/sdk";
import { createConnection } from "../src/server/connection.ts";

test("a partner key is kept only after NEAR Intents accepts it, for this user only", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "nofunder-")), "home", "partner-key");
  let revoked = "refused-key";
  const open = (apiKey: string) => {
    const api = createAgentApi({ apiKey });
    api.whoami = async () => {
      if (apiKey === "refused-key" || apiKey === revoked) throw new AgentApiError(401, undefined);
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
  await connection.connect("another-key");
  assert.equal(readFileSync(path, "utf8"), "accepted-key");

  // The portal revoked it: a new key takes its place, and a refused one still does not.
  revoked = "accepted-key";
  await assert.rejects(connection.connect("refused-key"), /does not accept/);
  assert.equal(readFileSync(path, "utf8"), "accepted-key");
  await connection.connect("another-key");
  assert.equal(readFileSync(path, "utf8"), "another-key");
});
