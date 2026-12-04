import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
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

function fileResponse(path: string, root: string): Response {
  const rel = path.slice(root.length);
  const name = rel.split(sep).pop() ?? "";
  const cache = NO_CACHE_FILES.has(name) ? REVALIDATE : rel.includes(HASHED_ASSET_DIR) ? IMMUTABLE : REVALIDATE;
  return new Response(readFileSync(path), {
    headers: { "Content-Type": MIME[extname(path).toLowerCase()] ?? "application/octet-stream", "Cache-Control": cache },
  });
}

/** Serve the built PWA with SPA fallback to index.html. API and admin paths are never shadowed. */
export function registerStatic(app: Hono<AppEnv>, appDir: string | null): void {
  if (!appDir || !existsSync(join(appDir, "index.html"))) return;
  const root = resolve(appDir);
  app.get("*", (c, next) => {
    if (c.req.path.startsWith(`${API_PREFIX}/`) || c.req.path.startsWith(`${ADMIN_PREFIX}/`)) return next();
    const file = safeFile(root, c.req.path);
    if (file) return fileResponse(file, root);
    if (extname(c.req.path)) return next();
    return fileResponse(join(root, "index.html"), root);
  });
}
