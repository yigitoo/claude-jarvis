import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { MockState } from "./state.ts";
import { seed } from "./seed.ts";
import { table } from "./routes.ts";
import { speechTable } from "./speech.ts";
import { ttsTable } from "./tts.ts";
import { problem, readBody, type Ctx } from "./http.ts";

/**
 * Mock Jarvis daemon: just enough of protocol v1 for development, e2e and screenshots.
 *   node test/mock/server.ts [--port 7777] [--static dist]
 */
const args = new Map(process.argv.slice(2).flatMap((a, i, all) => (a.startsWith("--") ? [[a.slice(2), all[i + 1] ?? ""]] : [])));
const PORT = Number(args.get("port") || 7777);
const STATIC = args.get("static") ? resolve(args.get("static") as string) : null;
const HEARTBEAT_MS = 15_000;
const PUBLIC = new Set(["health", "pair"]);
const ROUTES = [...table, ...speechTable, ...ttsTable];
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".wasm": "application/wasm", ".task": "application/octet-stream", ".map": "application/json" };

const state = new MockState();
seed(state);

function sse(ctx: Ctx) {
  const last = Number(ctx.req.headers["last-event-id"] ?? 0);
  ctx.res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
  const send = (e: { seq: number; type: string }) => ctx.res.write(`id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  ctx.res.write(": connected\n\n");
  if (last) state.bus.since(last).forEach(send);
  const off = state.bus.subscribe(send);
  const beat = setInterval(() => state.bus.emit({ type: "heartbeat" }), HEARTBEAT_MS);
  ctx.req.on("close", () => {
    off();
    clearInterval(beat);
  });
}

async function serveStatic(path: string, res: Ctx["res"]) {
  if (!STATIC) return false;
  const file = normalize(join(STATIC, path === "/" ? "index.html" : path));
  if (!file.startsWith(STATIC)) return false;
  const target = (await stat(file).catch(() => null))?.isFile() ? file : join(STATIC, "index.html");
  res.writeHead(200, { "Content-Type": MIME[extname(target)] ?? "application/octet-stream" });
  res.end(await readFile(target));
  return true;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const ctx: Ctx = { req, res, url, params: {}, body: undefined, deviceId: null };
  try {
    const route = ROUTES.find((r) => r.method === req.method && r.pattern.test(url.pathname));
    if (!route) {
      if (req.method === "GET" && !url.pathname.startsWith("/v1/") && (await serveStatic(url.pathname, res))) return;
      return problem(ctx, 404, "Not found");
    }
    const m = route.pattern.exec(url.pathname);
    route.keys.forEach((k, i) => (ctx.params[k] = decodeURIComponent(m?.[i + 1] ?? "")));
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    ctx.deviceId = state.deviceByToken(token)?.id ?? null;
    if (!PUBLIC.has(route.name) && !ctx.deviceId) return problem(ctx, 401, "Unauthorized", "unauthorized");
    if (route.name === "events") return sse(ctx);
    ctx.body = await readBody(req);
    await route.handler(state, ctx);
  } catch (e) {
    problem(ctx, 400, "Bad request", "bad_request", e instanceof Error ? e.message : String(e));
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock jarvis daemon on http://127.0.0.1:${PORT}${STATIC ? ` (serving ${STATIC})` : ""}`));
