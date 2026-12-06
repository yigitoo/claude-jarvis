import type { Context } from "hono";
import type { AppEnv } from "./types.js";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const UNKNOWN_IP = "unknown";

export function isLoopback(addr: string | undefined): boolean {
  return addr !== undefined && LOOPBACK.has(addr);
}

export function socketAddress(c: Context<AppEnv>): string | undefined {
  return c.env?.incoming?.socket?.remoteAddress;
}

/** Headers set by a local reverse proxy (tailscale serve sets these). */
export function isProxied(c: Context<AppEnv>): boolean {
  return Boolean(c.req.header("x-forwarded-for") || c.req.header("tailscale-user-login") || c.req.header("forwarded"));
}

/**
 * Client IP for rate limiting. Only a loopback peer (tailscale serve) is trusted to
 * supply X-Forwarded-For; otherwise the socket address is used.
 */
export function clientIp(c: Context<AppEnv>): string {
  const sock = socketAddress(c);
  // The last entry is the one the trusted local proxy added; earlier ones are whatever the
  // client sent, so taking the first would let each request pick its own rate-limit bucket.
  const fwd = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (isLoopback(sock) && fwd) return fwd;
  return sock ?? UNKNOWN_IP;
}
