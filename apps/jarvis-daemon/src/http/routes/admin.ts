import type { Hono, MiddlewareHandler } from "hono";
import { IdSchema, PAIR_FRAGMENT_PREFIX } from "@superskill/protocol";
import { ADMIN_HEADER, ADMIN_PREFIX, adminRoutes, type AdminStatus, type PairCodeResponse } from "../../admin/contract.js";
import { ProblemCode, notFound } from "../../errors.js";
import { ACTIVE_STATUSES } from "../../tasks/task-store.js";
import { safeEqual } from "../../util/crypto.js";
import { isLoopback, isProxied, socketAddress } from "../client-ip.js";
import type { HttpDeps } from "../deps.js";
import { problem } from "../problem.js";
import type { AppEnv } from "../types.js";
import { param } from "../validate.js";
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
    const { code, expiresAt } = d.pairing.create();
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

  app.post(adminRoutes.artifactChanged, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.artifacts.announceById(id)) throw notFound(`Artifact ${id}`);
    return c.body(null, 204);
  });
}
