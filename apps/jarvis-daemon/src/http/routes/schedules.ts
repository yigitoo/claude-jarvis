import type { Hono } from "hono";
import { CreateScheduleRequestSchema, IdSchema, PatchScheduleRequestSchema } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

export function registerSchedules(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listSchedules");
  app.on(list.method, list.path, (c) => c.json(d.schedules.list()));

  const create = routeOf("createSchedule");
  app.on(create.method, create.path, async (c) => c.json(d.schedules.create(await jsonBody(c, CreateScheduleRequestSchema)), 201));

  const patch = routeOf("patchSchedule");
  app.on(patch.method, patch.path, async (c) => c.json(d.schedules.patch(param(c, "id", IdSchema), await jsonBody(c, PatchScheduleRequestSchema))));

  const del = routeOf("deleteSchedule");
  app.on(del.method, del.path, (c) => {
    if (!d.schedules.delete(param(c, "id", IdSchema))) throw notFound("Schedule");
    return c.body(null, 204);
  });

  const run = routeOf("runSchedule");
  app.on(run.method, run.path, (c) => {
    const task = d.schedules.run(param(c, "id", IdSchema));
    c.set("auditTaskId", task.id);
    return c.json(task, 201);
  });
}
