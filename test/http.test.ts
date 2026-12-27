import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { createApp } from "../src/server/app.ts";
import { createHttpServer } from "../src/server/http.ts";
import { memoryStore } from "./fakes.ts";

const PORT = 4199;
const origin = `http://localhost:${PORT}`;

function call(method: string, path: string, headers: Record<string, string>) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ port: PORT, host: "127.0.0.1", method, path, headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end(method === "POST" ? "{}" : undefined);
  });
}

test("local server never leaks the grant token and rejects foreign callers", async () => {
  const store = memoryStore({ grantToken: "ngt_secret", creating: { correlationId: "op", agentId: "a", grantToken: "ngt_secret", wallets: [], at: 0 } });
  const app = createApp({ connection: { api: () => null, connect: async () => undefined }, store, walletWei: async () => Promise.reject(new Error("node down")), origin });
  const server = createHttpServer(app, origin, "dist").listen(PORT, "127.0.0.1");
  await once(server, "listening");
  try {
    const host = `localhost:${PORT}`;
    const state = await call("GET", "/api/state", { host });
    assert.equal(state.status, 200);
    assert.ok(!state.body.includes("ngt_secret"));
    // A silent node leaves the balance unknown. It never reads as empty, and the page still works.
    assert.match(state.body, /"wei":null/);
    assert.equal((await call("GET", "/api/state", { host: "evil.test" })).status, 421);
    const json = { host, "content-type": "application/json" };
    for (const path of ["/api/keeper", "/api/key"]) {
      assert.equal((await call("POST", path, { ...json, origin: "http://evil.test" })).status, 403);
    }
  } finally {
    server.close();
  }
});
