import type { MiddlewareHandler } from "hono";
import type { AuditLog } from "../../audit.js";
import type { AppEnv } from "../types.js";

/** One JSONL line per authenticated API call: who, what route, which task. */
export function auditTrail(audit: AuditLog): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    // The HUD polls load and weather every few seconds: those reads say nothing about who did what.
    if (c.req.method === "GET" && c.res.status < 400 && c.req.path.startsWith("/v1/system/")) return;
    const device = c.get("device");
    // An address already blocked for bad tokens: its first failures are on record; logging every
    // further try would let a flood rotate the real history out of the log.
    if (!device && c.res.status === 429) return;
    audit.write({
      deviceId: device?.id ?? null,
      userId: device?.userId ?? null,
      ip: c.get("ip") ?? null,
      method: c.req.method,
      route: c.req.routePath,
      path: c.req.path,
      status: c.res.status,
      taskId: c.get("auditTaskId") ?? null,
      resourceId: c.req.param("id") ?? null,
    });
  };
}
