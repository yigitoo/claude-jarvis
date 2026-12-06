import type { Hono } from "hono";
import { CreateActionRequestSchema, IdSchema, RunActionRequestSchema } from "@superskill/protocol";
import { toPublicAction } from "../../actions/action-service.js";
import { ConfigError } from "../../config/config.js";
import { ProblemCode, ServiceError } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Actions are listed, triggered, added and removed from the app (the CLI can do the same). */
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

  const create = routeOf("createAction");
  app.on(create.method, create.path, async (c) => {
    const body = await jsonBody(c, CreateActionRequestSchema);
    // Task actions carry their prompt; their target is only a label.
    const target = body.kind === "task" ? (body.target || body.task?.prompt.slice(0, 60) || "") : body.target;
    if (!target) throw new ServiceError(422, ProblemCode.validation, "Missing target", "Say what the action opens or does.");
    try {
      return c.json(toPublicAction(d.config.addAction({ ...body, target })), 201);
    } catch (e) {
      if (e instanceof ConfigError) throw new ServiceError(422, ProblemCode.validation, "Couldn't add the action", e.message);
      throw e;
    }
  });

  const del = routeOf("deleteAction");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.actions.exists(id)) throw new ServiceError(404, ProblemCode.notFound, "Action not found");
    d.config.removeAction(id);
    return c.json({ ok: true as const });
  });
}
