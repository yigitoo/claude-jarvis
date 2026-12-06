import type { Hono } from "hono";
import { CreateIssueRequestSchema, CreateTodoRequestSchema, IdSchema, IssueQuerySchema, PatchIssueRequestSchema, PatchTodoRequestSchema } from "@superskill/protocol";
import { z } from "zod";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const IssueNumberSchema = z.coerce.number().int().positive().max(10_000_000);

/**
 * A project's issues: its own to-do list (kept here) and its GitHub issues (through gh). Opening
 * or closing a GitHub issue is the person's own action from a paired device, as on github.com.
 */
export function registerIssues(app: Hono<AppEnv>, d: HttpDeps): void {
  // Only projects you are a member of; your own to-do list in them.
  const user = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;

  const listT = routeOf("listTodos");
  app.on(listT.method, listT.path, (c) => c.json({ todos: d.todos.list(user(c), d.access.get(user(c), param(c, "id", IdSchema)).id) }));

  const createT = routeOf("createTodo");
  app.on(createT.method, createT.path, async (c) => {
    const w = d.access.get(user(c), param(c, "id", IdSchema));
    const { title } = await jsonBody(c, CreateTodoRequestSchema);
    const todo = d.todos.add(user(c), w.id, title);
    d.changed(user(c), "todos", w.id);
    return c.json(todo, 201);
  });

  const patchT = routeOf("patchTodo");
  app.on(patchT.method, patchT.path, async (c) => {
    const w = d.access.get(user(c), param(c, "id", IdSchema));
    const todo = d.todos.patch(user(c), w.id, param(c, "todoId", IdSchema), await jsonBody(c, PatchTodoRequestSchema));
    d.changed(user(c), "todos", w.id);
    return c.json(todo);
  });

  const delT = routeOf("deleteTodo");
  app.on(delT.method, delT.path, (c) => {
    const w = d.access.get(user(c), param(c, "id", IdSchema));
    d.todos.remove(user(c), w.id, param(c, "todoId", IdSchema));
    d.changed(user(c), "todos", w.id);
    return c.body(null, 204);
  });

  const listI = routeOf("listIssues");
  app.on(listI.method, listI.path, async (c) => c.json(await d.issues.list(d.access.get(user(c), param(c, "id", IdSchema)), query(c, IssueQuerySchema).state)));

  const createI = routeOf("createIssue");
  app.on(createI.method, createI.path, async (c) => {
    const w = d.access.get(user(c), param(c, "id", IdSchema));
    const { title, body } = await jsonBody(c, CreateIssueRequestSchema);
    return c.json(await d.issues.create(w, title, body), 201);
  });

  const patchI = routeOf("patchIssue");
  app.on(patchI.method, patchI.path, async (c) => {
    const w = d.access.get(user(c), param(c, "id", IdSchema));
    const { state } = await jsonBody(c, PatchIssueRequestSchema);
    await d.issues.setState(w, param(c, "number", IssueNumberSchema), state);
    return c.body(null, 204);
  });
}
