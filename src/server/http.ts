import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import type { App } from "./app.ts";
import { BadRequest } from "./errors.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
};

const HEADERS = {
  "content-security-policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

async function body(request: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 32_768) throw new BadRequest("That is too much text");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || "{}");
  } catch {
    throw new BadRequest("invalid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new BadRequest("expected a JSON object");
  }
  return { ...parsed };
}

function send(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { ...HEADERS, "cache-control": "no-store", "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

export function createHttpServer(app: App, origin: string, dist: string): Server {
  const host = new URL(origin).host;
  const root = resolve(dist);

  return createServer(async (request, response) => {
    try {
      // Rejecting other Host names blocks DNS rebinding against this local server.
      if (request.headers.host !== host) return send(response, 421, { error: `open ${origin}` });
      const path = new URL(request.url ?? "/", origin).pathname;

      if (path === "/api/alive") return response.writeHead(200, HEADERS).end("nofunder");
      if (path === "/api/state" && request.method === "GET") return send(response, 200, await app.state());
      if (path.startsWith("/api/")) {
        const sameOrigin = request.headers.origin === origin;
        const json = request.headers["content-type"] === "application/json";
        if (request.method !== "POST" || !sameOrigin || !json) return send(response, 403, { error: "forbidden" });
        return send(response, 200, await app.post(path, await body(request)));
      }

      const file = resolve(join(root, path === "/" ? "keeper.html" : path));
      if (!file.startsWith(root + sep)) return send(response, 404, { error: "not found" });
      const content = await readFile(file).catch(() => null);
      if (content) {
        response.writeHead(200, { ...HEADERS, "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
        return response.end(content);
      }
      const missing = await readFile(join(root, "404.html")).catch(() => "Not found");
      response.writeHead(404, { ...HEADERS, "content-type": TYPES[".html"] });
      response.end(missing);
    } catch (error) {
      if (error instanceof BadRequest || error instanceof RangeError) return send(response, 400, { error: error.message });
      // Only the owner's own terminal gets the raw error. None of these requests moves money by itself.
      console.error(error);
      send(response, 502, { error: "NEAR Intents did not answer as expected. No money moved. Try again in a minute" });
    }
  });
}
