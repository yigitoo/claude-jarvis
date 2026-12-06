import type { Hono, MiddlewareHandler } from "hono";
import { z } from "zod";
import { CreateTaskRequestSchema, IdSchema, PAIR_FRAGMENT_PREFIX, PatchScheduleRequestSchema, ResolveApprovalRequestSchema, TaskStatusSchema } from "@superskill/protocol";
import { ADMIN_HEADER, ADMIN_PREFIX, adminRoutes, TERMINAL_CREATOR, type AdminStatus, type PairCodeResponse } from "../../admin/contract.js";
import { ProblemCode, notFound } from "../../errors.js";
import { LEGACY_OWNER } from "../../db/database.js";
import { ACTIVE_STATUSES } from "../../tasks/task-store.js";
import { safeEqual } from "../../util/crypto.js";
import { isLoopback, isProxied, socketAddress } from "../client-ip.js";
import type { HttpDeps } from "../deps.js";
import { problem } from "../problem.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";
import { speechBodyLimit, speechHandlers, ttsBodyLimit, ttsHandlers } from "./speech.js";

export interface AdminInfo {
  port: () => number;
  publicUrl: () => string;
}

function requireAdmin(secret: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const presented = c.req.header(ADMIN_HEADER) ?? "";
    // tailscale serve also connects from loopback, so reject anything proxied, then check the secret.
    if (!isLoopback(socketAddress(c)) || isProxied(c) || !safeEqual(presented, secret)) {
      return problem(c, 403, ProblemCode.forbidden, "Forbidden");
    }
    return next();
  };
}

/** Local admin API used by the `jarvis` CLI. */
export function registerAdmin(app: Hono<AppEnv>, d: HttpDeps, info: AdminInfo): void {
  if (!d.adminSecret) return;
  app.use(`${ADMIN_PREFIX}/*`, requireAdmin(d.adminSecret));

  app.post(adminRoutes.pairCode, (c) => {
    // `jarvis pair --user efe`: the new device signs in as that user.
    const user = c.req.query("user") ?? LEGACY_OWNER;
    if (!d.users.get(user)) return problem(c, 404, ProblemCode.notFound, "Unknown user", `No user "${user}" on this hub. Users: ${d.users.list().map((u) => u.id).join(", ")}.`);
    const { code, expiresAt } = d.pairing.create(user);
    const body: PairCodeResponse = { code, url: `${info.publicUrl()}/${PAIR_FRAGMENT_PREFIX}${code}`, expiresAt: expiresAt.toISOString() };
    return c.json(body);
  });

  app.get(adminRoutes.status, (c) => {
    const all = d.tasks.list({ limit: Number.MAX_SAFE_INTEGER }).items;
    const body: AdminStatus = {
      name: d.config.get().name,
      userName: d.config.get().user.name,
      version: d.version,
      pid: process.pid,
      port: info.port(),
      publicUrl: d.config.get().publicUrl,
      reachableAt: info.publicUrl(),
      devices: d.devices.list().length,
      tasks: {
        running: all.filter((t) => ACTIVE_STATUSES.has(t.status)).length,
        queued: all.filter((t) => t.status === "queued").length,
        total: all.length,
      },
      pendingApprovals: d.approvals.list("pending").length,
      sseClients: d.bus.subscriberCount,
    };
    return c.json(body);
  });

  app.get(adminRoutes.devices, (c) => c.json(d.devices.list(true).map(({ tokenHash: _hash, ...rest }) => rest)));

  app.delete(adminRoutes.revokeDevice, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.devices.revoke(id)) throw notFound(`Device ${id}`);
    d.streams.closeDevice(id);
    return c.body(null, 204);
  });

  const speech = speechHandlers(d);
  app.get(adminRoutes.speechStatus, speech.status);
  app.post(adminRoutes.speechTranscribe, speechBodyLimit, speech.transcribe);
  app.post(adminRoutes.speechDownload, speech.download);
  const tts = ttsHandlers(d);
  app.get(adminRoutes.ttsStatus, tts.status);
  app.post(adminRoutes.ttsSynthesize, ttsBodyLimit, tts.synthesize);

  // Terminal tasks run through the same queue, mode policy and approval gate as phone tasks; the
  // person at the terminal (or on SSH to it) holds the admin secret, so they may answer approvals.
  // `jarvis tasks`: the newest chats' turns, archived ones left out.
  const AdminTaskListSchema = z.object({ status: TaskStatusSchema.optional(), workspaceId: IdSchema.optional(), limit: z.coerce.number().int().min(1).max(50).default(15) });
  app.get(adminRoutes.createTask, (c) => {
    const q = query(c, AdminTaskListSchema);
    return c.json(d.tasks.list({ status: q.status, workspaceId: q.workspaceId, limit: q.limit }));
  });
  app.post(adminRoutes.createTask, async (c) => c.json(d.tasks.create(await jsonBody(c, CreateTaskRequestSchema), TERMINAL_CREATOR), 201));
  app.get(adminRoutes.task, (c) => c.json(d.tasks.get(param(c, "id", IdSchema))));
  app.post(adminRoutes.cancelTask, (c) => c.json(d.tasks.cancel(param(c, "id", IdSchema))));
  app.get(adminRoutes.approvals, (c) => c.json(d.approvals.list("pending")));
  app.post(adminRoutes.resolveApproval, async (c) => {
    const r = d.approvals.resolve(param(c, "id", IdSchema), await jsonBody(c, ResolveApprovalRequestSchema));
    if (r.kind === "not_found") throw notFound("Approval");
    return c.json(r.approval);
  });

  // The same schedule service the app uses: changes show on the phone at once.
  app.get(adminRoutes.schedules, (c) => c.json(d.schedules.list()));
  app.patch(adminRoutes.schedule, async (c) => c.json(d.schedules.patch(param(c, "id", IdSchema), await jsonBody(c, PatchScheduleRequestSchema))));
  app.post(adminRoutes.runSchedule, (c) => c.json(d.schedules.run(param(c, "id", IdSchema)), 201));

  app.post(adminRoutes.artifactChanged, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.artifacts.announceById(id)) throw notFound(`Artifact ${id}`);
    return c.body(null, 204);
  });
}
