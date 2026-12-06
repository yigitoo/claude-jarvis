import type { MiddlewareHandler } from "hono";
import { ProblemCode } from "../../errors.js";
import type { DeviceStore } from "../../security/devices.js";
import type { RateLimiter } from "../../security/ratelimit.js";
import { clientIp } from "../client-ip.js";
import { problem } from "../problem.js";
import type { AppEnv } from "../types.js";

const BEARER_RE = /^Bearer\s+(\S+)$/i;

export function bearerToken(header: string | undefined): string | null {
  return BEARER_RE.exec(header ?? "")?.[1] ?? null;
}

/** Bearer device auth; repeated failures from one IP are rate limited. */
export function requireDevice(devices: DeviceStore, failures: RateLimiter): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const ip = clientIp(c);
    c.set("ip", ip);
    const token = bearerToken(c.req.header("authorization"));
    const device = token ? devices.authenticate(token) : null;
    // A valid device always gets in: someone else's bad guesses from the same address (a shared
    // NAT, the tailnet relay) must not lock it out. Only failures are rate limited.
    if (!device && failures.blocked(ip)) {
      return problem(c, 429, ProblemCode.rateLimited, "Too many failed attempts", undefined, { "Retry-After": String(failures.retryAfterSeconds(ip)) });
    }
    if (!device) {
      failures.hit(ip);
      return problem(c, 401, ProblemCode.unauthorized, "Unauthorized", "Missing, invalid or revoked device token", { "WWW-Authenticate": 'Bearer realm="jarvis"' });
    }
    c.set("device", device);
    return next();
  };
}
