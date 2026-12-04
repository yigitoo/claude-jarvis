import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { CreateTaskRequestSchema, IdSchema, TaskStatusSchema } from "@superskill/protocol";
import { BODY_LIMIT_TASK_BYTES, TASK_PAGE_DEFAULT, TASK_PAGE_MAX } from "../../constants.js";
import { ProblemCode, ServiceError } from "../../errors.js";
import { IdempotencyStore } from "../../tasks/idempotency.js";
import type { HttpDeps } from "../deps.js";
import { problem } from "../problem.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const ListQuerySchema = z.object({
  workspaceId: IdSchema.optional(),
  status: TaskStatusSchema.optional(),
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(TASK_PAGE_MAX).default(TASK_PAGE_DEFAULT),
});

const IDEMPOTENCY_HEADER = "idempotency-key";

export function registerTasks(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listTasks");
  app.on(list.method, list.path, (c) => c.json(d.tasks.list(query(c, ListQuerySchema))));

  const create = routeOf("createTask");
  const limit = bodyLimit({
    maxSize: BODY_LIMIT_TASK_BYTES,
    onError: (c) => problem(c, 413, ProblemCode.payloadTooLarge, "Request too large"),
  });
  app.on(create.method, create.path, limit, async (c) => {
    const body = await jsonBody(c, CreateTaskRequestSchema);
    const device = c.get("device");
    const key = c.req.header(IDEMPOTENCY_HEADER);
    if (key === undefined) {
      const task = d.tasks.create(body, device.id);
      c.set("auditTaskId", task.id);
      return c.json(task, 201);
    }
    try {
      IdempotencyStore.validate(key);
    } catch (err) {
      throw new ServiceError(400, ProblemCode.badRequest, "Invalid Idempotency-Key", (err as Error).message);
    }
    const seen = d.idempotency.lookup(device.id, key, body);
    if (seen.kind === "conflict") throw new ServiceError(422, ProblemCode.idempotencyConflict, "Idempotency-Key reused with a different request");
    if (seen.kind === "hit" && d.tasks.exists(seen.taskId)) return c.json(d.tasks.get(seen.taskId).task, 200);
    const task = d.tasks.create(body, device.id);
    d.idempotency.remember(device.id, key, body, task.id);
    c.set("auditTaskId", task.id);
    return c.json(task, 201);
  });

  const get = routeOf("getTask");
  app.on(get.method, get.path, (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    return c.json(d.tasks.get(id));
  });

  const cancel = routeOf("cancelTask");
  app.on(cancel.method, cancel.path, (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    return c.json(d.tasks.cancel(id));
  });
}
