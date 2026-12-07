import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import { brotliCompressSync, constants as zlib, gzipSync } from "node:zlib";
import type { Hono } from "hono";
import { API_PREFIX } from "@superskill/protocol";
import { ADMIN_PREFIX } from "../admin/contract.js";
import type { AppEnv } from "./types.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".tflite": "application/octet-stream",
};
const IMMUTABLE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";
const HASHED_ASSET_DIR = `${sep}assets${sep}`;
/** Never cache the service worker so updates roll out immediately. */
const NO_CACHE_FILES = new Set(["index.html", "sw.js", "service-worker.js", "manifest.webmanifest"]);

function safeFile(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const p = resolve(root, "." + normalize("/" + decoded));
  if (p !== root && !p.startsWith(root + sep)) return null;
  return existsSync(p) && statSync(p).isFile() ? p : null;
}

/** Text formats worth compressing; images, fonts, wasm and model files are already compact. */
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg", ".txt"]);
const MIN_COMPRESS_BYTES = 1024;
const MAX_CACHED = 200;
/**
 * Brotli 9, not 11: compression runs on the event loop, and 11 takes ~1 s for the 900 kB main
 * chunk (blocking SSE and approvals) for a body only ~7% smaller. 9 takes ~30 ms.
 */
const BROTLI_ASSET_QUALITY = 9;
type Encoding = "br" | "gzip";

/** The best encoding the client accepts: br, then gzip, else none (q=0 means refused). */
export function pickEncoding(acceptEncoding: string | undefined): Encoding | null {
  if (!acceptEncoding) return null;
  const accepted = new Set(
    acceptEncoding
      .split(",")
      .map((part) => part.trim().split(";"))
      .filter(([, ...params]) => !params.some((p) => /^\s*q\s*=\s*0(\.0*)?\s*$/.test(p)))
      .map(([name]) => name!.trim().toLowerCase()),
  );
  if (accepted.has("br")) return "br";
  if (accepted.has("gzip")) return "gzip";
  return null;
}

/**
 * Compressed bodies, built once per file content: the phone reaches the daemon over Tailscale,
 * where the main chunk is ~1.5 MB raw and ~390 kB as brotli.
 */
const compressed = new Map<string, Buffer>();
function compress(raw: Buffer, enc: Encoding, immutable: boolean): Buffer {
  // Keyed by content, not path + mtime: a rebuild that lands between a stat and a read (or keeps
  // the mtime) must never leave an old index.html pointing at deleted chunks.
  const key = `${enc}:${createHash("sha1").update(raw).digest("base64")}`;
  const hit = compressed.get(key);
  if (hit) return hit;
  const body =
    enc === "br"
      ? brotliCompressSync(raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: immutable ? BROTLI_ASSET_QUALITY : 5, [zlib.BROTLI_PARAM_SIZE_HINT]: raw.length } })
      : gzipSync(raw, { level: 9 });
  if (compressed.size >= MAX_CACHED) compressed.delete(compressed.keys().next().value!);
  compressed.set(key, body);
  return body;
}

function fileResponse(path: string, root: string, acceptEncoding: string | undefined): Response {
  const rel = path.slice(root.length);
  const name = rel.split(sep).pop() ?? "";
  const immutable = !NO_CACHE_FILES.has(name) && rel.includes(HASHED_ASSET_DIR);
  const ext = extname(path).toLowerCase();
  const headers: Record<string, string> = { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": immutable ? IMMUTABLE : REVALIDATE };
  const raw = readFileSync(path);
  if (!COMPRESSIBLE.has(ext)) return new Response(raw, { headers });
  headers["Vary"] = "Accept-Encoding";
  const enc = raw.length >= MIN_COMPRESS_BYTES ? pickEncoding(acceptEncoding) : null;
  if (!enc) return new Response(raw, { headers });
  headers["Content-Encoding"] = enc;
  return new Response(compress(raw, enc, immutable), { headers });
}

/** Serve the built PWA with SPA fallback to index.html. API and admin paths are never shadowed. */
export function registerStatic(app: Hono<AppEnv>, appDir: string | null): void {
  if (!appDir || !existsSync(join(appDir, "index.html"))) return;
  const root = resolve(appDir);
  app.get("*", (c, next) => {
    if (c.req.path.startsWith(`${API_PREFIX}/`) || c.req.path.startsWith(`${ADMIN_PREFIX}/`)) return next();
    const file = safeFile(root, c.req.path);
    if (file) return fileResponse(file, root, c.req.header("accept-encoding"));
    if (extname(c.req.path)) return next();
    return fileResponse(join(root, "index.html"), root, c.req.header("accept-encoding"));
  });
}
