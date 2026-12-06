import type { MiddlewareHandler } from "hono";
import { API_PREFIX } from "@superskill/protocol";

/** CSP for the PWA shell (everything same-origin; inline styles allowed for UI libraries). */
export const APP_CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' lets the page compile WebAssembly (the on-device gesture model) and nothing
  // else: string eval stays blocked.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // ipc: / ipc.localhost: the desktop app's IPC endpoint (Tauri). Without it every bridge call in
  // the desktop app first fails the CSP, then falls back to postMessage. Not reachable from a browser.
  "connect-src 'self' ipc: http://ipc.localhost",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const COMMON: Record<string, string> = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "microphone=(self), camera=(self), geolocation=(), payment=(), usb=()",
};

/** Strict headers on every response; routes may override CSP (artifact view). */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(COMMON)) c.res.headers.set(k, v);
  if (!c.res.headers.has("Content-Security-Policy")) c.res.headers.set("Content-Security-Policy", APP_CSP);
  if (!c.res.headers.has("X-Frame-Options")) c.res.headers.set("X-Frame-Options", "DENY");
  if (c.req.path.startsWith(`${API_PREFIX}/`) && !c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
};
