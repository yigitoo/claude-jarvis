import type { Hono } from "hono";
import { IdSchema, RunActionRequestSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Actions are listed/triggered from the phone; defined only on the computer. */
export function registerActions(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listActions");
  app.on(list.method, list.path, (c) => c.json(d.actions.list()));

  const run = routeOf("runAction");
  app.on(run.method, run.path, async (c) => {
    const id = param(c, "id", IdSchema);
    const { via } = await jsonBody(c, RunActionRequestSchema);
    const res = await d.actions.run(id, via);
    if (res.taskId) c.set("auditTaskId", res.taskId);
    return c.json(res);
  });
}
