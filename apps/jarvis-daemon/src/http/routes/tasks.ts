import type { Hono } from "hono";
import { z } from "zod";
import { CreateTaskRequestSchema, PatchTaskRequestSchema, TrashTasksRequestSchema, IDEMPOTENCY_KEY_HEADER, IdSchema, TaskStatusSchema } from "@superskill/protocol";
import { BODY_LIMIT_TASK_BYTES, TASK_PAGE_DEFAULT, TASK_PAGE_MAX } from "../../constants.js";
import { ProblemCode, ServiceError, errorMessage } from "../../errors.js";
import { limitBody } from "../body-limit.js";
import { IdempotencyStore } from "../../tasks/idempotency.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const ListQuerySchema = z.object({
  workspaceId: IdSchema.optional(),
  status: TaskStatusSchema.optional(),
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(TASK_PAGE_MAX).default(TASK_PAGE_DEFAULT),
  archived: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

export function registerTasks(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listTasks");
  app.on(list.method, list.path, (c) => c.json(d.tasks.list({ ...query(c, ListQuerySchema), userId: c.get("device").userId })));

  const create = routeOf("createTask");
  app.on(create.method, create.path, limitBody(BODY_LIMIT_TASK_BYTES), async (c) => {
    const body = await jsonBody(c, CreateTaskRequestSchema);
    const device = c.get("device");
    const key = c.req.header(IDEMPOTENCY_KEY_HEADER);
    // Library files as context (yours only: someone else's id is a 404), and the chat's own
    // images kept in your Library, linked to this chat.
    const start = () => {
      const extra = body.libraryFileIds?.length ? d.library.contextFor(body.libraryFileIds, device.userId, body.attachments?.length ?? 0) : undefined;
      const task = d.tasks.create(body, device.id, device.userId, extra);
      if (body.attachments?.length) d.library.saveChatAttachments(device.userId, task.id, body.attachments);
      return task;
    };
    if (key === undefined) {
      const task = start();
      c.set("auditTaskId", task.id);
      return c.json(task, 201);
    }
    try {
      IdempotencyStore.validate(key);
    } catch (err) {
      throw new ServiceError(400, ProblemCode.badRequest, "Invalid Idempotency-Key", errorMessage(err));
    }
    const seen = d.idempotency.lookup(device.id, key, body);
    if (seen.kind === "conflict") throw new ServiceError(422, ProblemCode.idempotencyConflict, "Idempotency-Key reused with a different request");
    if (seen.kind === "hit" && d.tasks.exists(seen.taskId, device.userId)) return c.json(d.tasks.get(seen.taskId, device.userId).task, 200);
    const task = start();
    d.idempotency.remember(device.id, key, body, task.id);
    c.set("auditTaskId", task.id);
    return c.json(task, 201);
  });

  const get = routeOf("getTask");
  app.on(get.method, get.path, (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    return c.json(d.tasks.get(id, c.get("device").userId));
  });

  const patch = routeOf("patchTask");
  app.on(patch.method, patch.path, async (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    return c.json(d.tasks.update(id, await jsonBody(c, PatchTaskRequestSchema), c.get("device").userId));
  });

  const trash = routeOf("trashTasks");
  app.on(trash.method, trash.path, async (c) => {
    const body = await jsonBody(c, TrashTasksRequestSchema);
    return c.json(d.tasks.trashAll(c.get("device").userId, body.workspaceId));
  });

  const del = routeOf("deleteTask");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    d.tasks.remove(id, c.get("device").userId);
    return c.body(null, 204);
  });

  const cancel = routeOf("cancelTask");
  app.on(cancel.method, cancel.path, (c) => {
    const id = param(c, "id", IdSchema);
    c.set("auditTaskId", id);
    return c.json(d.tasks.cancel(id, c.get("device").userId));
  });
}
