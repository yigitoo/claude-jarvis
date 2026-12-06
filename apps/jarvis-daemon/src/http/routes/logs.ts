import type { Hono } from "hono";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

/** Settings > Logs: what the daemon printed lately (secrets redacted). */
export function registerLogs(app: Hono<AppEnv>, d: HttpDeps): void {
  const r = routeOf("daemonLogs");
  app.on(r.method, r.path, (c) => {
    const n = Number(c.req.query("limit") ?? 300);
    return c.json(d.logs.recent(Number.isFinite(n) ? Math.min(Math.max(1, Math.floor(n)), 1000) : 300));
  });
}
