import type { MiddlewareHandler } from "hono";
import type { AuditLog } from "../../audit.js";
import type { AppEnv } from "../types.js";

/** One JSONL line per authenticated API call: who, what route, which task. */
export function auditTrail(audit: AuditLog): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    const device = c.get("device");
    audit.write({
      deviceId: device?.id ?? null,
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
