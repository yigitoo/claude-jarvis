import type { Hono } from "hono";
import { CreateScheduleRequestSchema, IdSchema, PatchScheduleRequestSchema } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Your own schedules only; each run starts as a chat of yours. */
export function registerSchedules(app: Hono<AppEnv>, d: HttpDeps): void {
  const me = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;
  const list = routeOf("listSchedules");
  app.on(list.method, list.path, (c) => c.json(d.schedules.list(me(c))));

  const create = routeOf("createSchedule");
  app.on(create.method, create.path, async (c) => {
    const s = d.schedules.create(await jsonBody(c, CreateScheduleRequestSchema), me(c));
    d.changed(me(c), "schedules", s.id);
    return c.json(s, 201);
  });

  const patch = routeOf("patchSchedule");
  app.on(patch.method, patch.path, async (c) => {
    const s = d.schedules.patch(param(c, "id", IdSchema), await jsonBody(c, PatchScheduleRequestSchema), me(c));
    d.changed(me(c), "schedules", s.id);
    return c.json(s);
  });

  const del = routeOf("deleteSchedule");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.schedules.delete(id, me(c))) throw notFound("Schedule");
    d.changed(me(c), "schedules", id);
    return c.body(null, 204);
  });

  const run = routeOf("runSchedule");
  app.on(run.method, run.path, (c) => {
    const task = d.schedules.run(param(c, "id", IdSchema), false, me(c));
    c.set("auditTaskId", task.id);
    return c.json(task, 201);
  });
}
