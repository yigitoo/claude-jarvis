import type { Hono } from "hono";
import { z } from "zod";
import { ApprovalSchema, IdSchema, ResolveApprovalRequestSchema } from "@superskill/protocol";
import { conflict, notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const ListQuerySchema = z.object({ status: ApprovalSchema.shape.status.optional() });

export function registerApprovals(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listApprovals");
  app.on(list.method, list.path, (c) => c.json(d.approvals.list(query(c, ListQuerySchema).status, c.get("device").userId)));

  const resolve = routeOf("resolveApproval");
  app.on(resolve.method, resolve.path, async (c) => {
    const id = param(c, "id", IdSchema);
    const body = await jsonBody(c, ResolveApprovalRequestSchema);
    const r = d.approvals.resolve(id, body, c.get("device").userId);
    if (r.kind === "not_found") throw notFound(`Approval ${id}`);
    c.set("auditTaskId", r.approval.taskId);
    if (r.kind === "not_pending") throw conflict(`Approval already ${r.approval.status}.`);
    return c.json(r.approval);
  });
}
