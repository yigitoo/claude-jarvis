// src/version.ts
var VERSION = "0.1.0";

// src/http/app.ts
import { Hono } from "hono";
import { bodyLimit as bodyLimit2 } from "hono/body-limit";

// src/constants.ts
var SECOND = 1e3;
var MINUTE = 60 * SECOND;
var HOUR = 60 * MINUTE;
var DEFAULT_PORT = 7777;
var LOOPBACK_HOST = "127.0.0.1";
var PAIR_CODE_LENGTH = 8;
var PAIR_CODE_TTL_MS = 5 * MINUTE;
var PAIR_CODES_MAX_OUTSTANDING = 5;
var PAIR_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
var TOKEN_BYTES = 32;
var TOKEN_MIN_LENGTH = 32;
var TOKEN_MAX_LENGTH = 256;
var LAST_SEEN_PERSIST_INTERVAL_MS = MINUTE;
var RATE_LIMIT_WINDOW_MS = MINUTE;
var PAIR_RATE_LIMIT_PER_WINDOW = 5;
var AUTH_FAILURE_LIMIT_PER_WINDOW = 10;
var EVENT_RING_CAPACITY = 2e3;
var SSE_HEARTBEAT_MS = 15 * SECOND;
var TASK_EVENT_LOG_MAX = 5e3;
var TASK_FLUSH_DEBOUNCE_MS = 500;
var APPROVAL_TIMEOUT_MS = 10 * MINUTE;
var APPROVALS_KEPT = 500;
var IDEMPOTENCY_TTL_MS = 24 * HOUR;
var IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
var TASK_PAGE_DEFAULT = 20;
var TASK_PAGE_MAX = 100;
var DEFAULT_MAX_TURNS = 200;
var SUMMARY_MAX_CHARS = 200;
var TOOL_RESULT_SUMMARY_MAX_CHARS = 300;
var TITLE_MAX_CHARS = 60;
var BODY_LIMIT_DEFAULT_BYTES = 256 * 1024;
var BODY_LIMIT_TASK_BYTES = 30 * 1024 * 1024;
var BRAIN_CONTEXT_CHARS = 4e3;
var BRAIN_CONTEXT_PAGES = 3;
var BRAIN_EXCERPT_CHARS = 240;
var BRAIN_SEARCH_DEFAULT_LIMIT = 10;
var BRAIN_SEARCH_MAX_LIMIT = 50;
var BRAIN_DIGEST_RESULT_CHARS = 1500;
var ARTIFACT_MAX_BYTES = 2 * 1024 * 1024;
var CHILD_KILL_GRACE_MS = 5 * SECOND;
var STDERR_TAIL_LINES = 50;
var ADMIN_REQUEST_TIMEOUT_MS = 5 * SECOND;
var AUDIT_FILE_MODE = 384;
var PRIVATE_FILE_MODE = 384;
var PRIVATE_DIR_MODE = 448;

// src/errors.ts
var ProblemCode = {
  badRequest: "bad_request",
  validation: "validation_failed",
  unauthorized: "unauthorized",
  forbidden: "forbidden",
  notFound: "not_found",
  conflict: "conflict",
  rateLimited: "rate_limited",
  payloadTooLarge: "payload_too_large",
  workspaceNotAllowed: "workspace_not_allowed",
  agentUnavailable: "agent_unavailable",
  idempotencyConflict: "idempotency_key_reused",
  invalidPairCode: "invalid_pair_code",
  actionFailed: "action_failed",
  internal: "internal_error"
};
var ServiceError = class extends Error {
  constructor(status, code, title, detail) {
    super(detail ?? title);
    this.status = status;
    this.code = code;
    this.title = title;
    this.name = "ServiceError";
  }
  status;
  code;
  title;
};
var notFound = (what) => new ServiceError(404, ProblemCode.notFound, "Not found", `${what} not found`);
var conflict = (detail) => new ServiceError(409, ProblemCode.conflict, "Conflict", detail);

// src/http/middleware/audit.ts
function auditTrail(audit) {
  return async (c, next) => {
    await next();
    const device = c.get("device");
    audit.write({
      deviceId: device?.id ?? null,
      ip: c.get("ip") ?? null,
      method: c.req.method,
      route: c.req.routePath,
      path: c.req.path,
      status: c.res.status,
      taskId: c.get("auditTaskId") ?? null,
      resourceId: c.req.param("id") ?? null
    });
  };
}

// src/http/client-ip.ts
var LOOPBACK = /* @__PURE__ */ new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
var UNKNOWN_IP = "unknown";
function isLoopback(addr) {
  return addr !== void 0 && LOOPBACK.has(addr);
}
function socketAddress(c) {
  return c.env?.incoming?.socket?.remoteAddress;
}
function isProxied(c) {
  return Boolean(c.req.header("x-forwarded-for") || c.req.header("tailscale-user-login") || c.req.header("forwarded"));
}
function clientIp(c) {
  const sock = socketAddress(c);
  const fwd = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (isLoopback(sock) && fwd) return fwd;
  return sock ?? UNKNOWN_IP;
}

// src/http/problem.ts
var PROBLEM_CONTENT_TYPE = "application/problem+json";
function problem(c, status, code, title, detail, headers = {}) {
  const body = { type: "about:blank", title, status, code, instance: c.req.path, ...detail ? { detail } : {} };
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": PROBLEM_CONTENT_TYPE, "Cache-Control": "no-store", ...headers } });
}
function errorToProblem(err, c) {
  if (err instanceof ServiceError) return problem(c, err.status, err.code, err.title, err.message === err.title ? void 0 : err.message);
  console.error(`[jarvis] unhandled error on ${c.req.method} ${c.req.path}:`, err);
  return problem(c, 500, ProblemCode.internal, "Internal error");
}

// src/http/middleware/auth.ts
var BEARER_RE = /^Bearer\s+(\S+)$/i;
function bearerToken(header) {
  return BEARER_RE.exec(header ?? "")?.[1] ?? null;
}
function requireDevice(devices, failures) {
  return async (c, next) => {
    const ip = clientIp(c);
    c.set("ip", ip);
    if (failures.blocked(ip)) {
      return problem(c, 429, ProblemCode.rateLimited, "Too many failed attempts", void 0, { "Retry-After": String(failures.retryAfterSeconds(ip)) });
    }
    const token = bearerToken(c.req.header("authorization"));
    const device = token ? devices.authenticate(token) : null;
    if (!device) {
      failures.hit(ip);
      return problem(c, 401, ProblemCode.unauthorized, "Unauthorized", "Missing, invalid or revoked device token", { "WWW-Authenticate": 'Bearer realm="jarvis"' });
    }
    c.set("device", device);
    return next();
  };
}

// src/http/middleware/same-origin.ts
function sameOrigin(allowedOrigins) {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (!origin) return next();
    const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
    const own = host ? [`http://${host}`, `https://${host}`] : [];
    if ([...own, ...allowedOrigins()].includes(origin)) return next();
    return problem(c, 403, ProblemCode.forbidden, "Cross-origin request refused", `Origin ${origin} is not allowed`);
  };
}

// src/http/middleware/security-headers.ts
var APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join("; ");
var ARTIFACT_HTML_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'";
var COMMON = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "microphone=(self), camera=(self), geolocation=(), payment=(), usb=()"
};
var securityHeaders = async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(COMMON)) c.res.headers.set(k, v);
  if (!c.res.headers.has("Content-Security-Policy")) c.res.headers.set("Content-Security-Policy", APP_CSP);
  if (!c.res.headers.has("X-Frame-Options")) c.res.headers.set("X-Frame-Options", "DENY");
  if (c.req.path.startsWith("/v1/") && !c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
};

// ../../packages/protocol/src/index.ts
import { z } from "zod";
var PROTOCOL_VERSION = 1;
var IdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
var IsoDateSchema = z.string().datetime();
var ProblemSchema = z.object({
  type: z.string().default("about:blank"),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().optional()
  // machine-readable, e.g. "unauthorized", "rate_limited", "workspace_not_allowed"
});
var AgentIdSchema = z.enum(["claude-code", "codex", "gemini", "opencode"]);
var AgentInfoSchema = z.object({
  id: AgentIdSchema,
  name: z.string(),
  available: z.boolean(),
  // binary/SDK found and signed in
  detail: z.string().optional(),
  /** Can relay per-tool approvals (canUseTool-style). Others run in their own sandbox/approval mode. */
  supportsApprovals: z.boolean(),
  supportsResume: z.boolean(),
  isDefault: z.boolean()
});
var HealthSchema = z.object({
  ok: z.literal(true),
  name: z.string(),
  // computer name shown in the app
  version: z.string(),
  protocol: z.literal(PROTOCOL_VERSION),
  claude: z.object({ available: z.boolean(), detail: z.string().optional() }),
  // kept for v1 compat
  agents: z.array(AgentInfoSchema).optional(),
  brain: z.object({ enabled: z.boolean(), pages: z.number().int().nonnegative() }).optional()
});
var PairRequestSchema = z.object({
  code: z.string().min(6).max(32),
  deviceName: z.string().min(1).max(64)
});
var PairResponseSchema = z.object({
  deviceId: IdSchema,
  token: z.string().min(32),
  // shown once; daemon stores only a SHA-256 hash
  computerName: z.string()
});
var DeviceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  createdAt: IsoDateSchema,
  lastSeenAt: IsoDateSchema.nullable(),
  current: z.boolean()
});
var WorkspaceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  path: z.string(),
  // display only; the app can never add or change paths
  hasSuperskill: z.boolean()
  // docs/superskill exists
});
var TaskModeSchema = z.enum(["ask", "plan", "build"]);
var TaskStatusSchema = z.enum([
  "queued",
  "running",
  "waiting_approval",
  "succeeded",
  "failed",
  "cancelled"
]);
var CreateTaskRequestSchema = z.object({
  workspaceId: IdSchema,
  prompt: z.string().min(1).max(2e4),
  mode: TaskModeSchema.default("build"),
  /** Continue a previous task's Claude session (follow-up message). */
  continueTaskId: IdSchema.optional(),
  source: z.enum(["text", "voice"]).default("text"),
  /** Which coding agent runs it; omitted = daemon default. Follow-ups must use the same agent. */
  agent: AgentIdSchema.optional(),
  /** "Look at this": camera snapshots / screenshots the agent should see (vision). Max 4, each <= 5 MB decoded. */
  attachments: z.array(z.lazy(() => AttachmentSchema)).max(4).optional()
});
var UsageSchema = z.object({
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
  durationMs: z.number().int().nonnegative().optional()
});
var TaskSchema = z.object({
  id: IdSchema,
  workspaceId: IdSchema,
  prompt: z.string(),
  mode: TaskModeSchema,
  status: TaskStatusSchema,
  title: z.string(),
  // short title derived from the prompt
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  createdBy: IdSchema,
  // deviceId or "local"
  continueTaskId: IdSchema.nullable(),
  result: z.string().nullable(),
  // final assistant summary (markdown)
  error: z.string().nullable(),
  usage: UsageSchema.nullable(),
  agent: AgentIdSchema.optional()
  // optional for v1 compat; daemon always sets it
});
var TaskPageSchema = z.object({
  items: z.array(TaskSchema),
  nextCursor: z.string().nullable()
});
var RiskSchema = z.enum(["low", "medium", "high"]);
var ApprovalSchema = z.object({
  id: IdSchema,
  taskId: IdSchema,
  tool: z.string(),
  // e.g. "Bash", "Write", "Edit", "WebFetch"
  summary: z.string(),
  // one human line: "Run: npm install zod"
  input: z.record(z.unknown()),
  // raw tool input, already redacted of secrets
  risk: RiskSchema,
  reason: z.string().optional(),
  // why the guard flagged it
  createdAt: IsoDateSchema,
  expiresAt: IsoDateSchema,
  // default 10 min; expiry == deny
  status: z.enum(["pending", "allowed", "denied", "expired"])
});
var ResolveApprovalRequestSchema = z.object({
  decision: z.enum(["allow", "deny"]),
  /** Allow this exact tool+pattern for the rest of the task. */
  remember: z.boolean().default(false),
  message: z.string().max(2e3).optional()
  // shown to Claude on deny
});
var BrainPageSchema = z.object({
  slug: z.string().min(1).max(200),
  // e.g. "projects/acme/decisions/2026-12-04-auth"
  title: z.string(),
  type: z.string().optional(),
  // project | decision | person | note | task-digest ...
  updatedAt: IsoDateSchema,
  excerpt: z.string()
});
var AttachmentSchema = z.object({
  kind: z.literal("image"),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  dataBase64: z.string().max(7e6),
  // ~5 MB decoded
  caption: z.string().max(500).optional()
  // e.g. "camera snapshot"
});
var ActionKindSchema = z.enum(["open-app", "open-url", "open-path", "task", "media"]);
var ActionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  // "Spotify", "Open the repo", "Standup report"
  kind: ActionKindSchema,
  target: z.string(),
  // display only
  /** Spoken phrases that trigger it ("spotify'i ac", "open spotify"); matched case/diacritic-insensitively. */
  phrases: z.array(z.string()).default([]),
  confirm: z.boolean().default(false)
  // require an extra tap before running
});
var RunActionRequestSchema = z.object({ via: z.enum(["tap", "voice", "gesture"]) });
var RunActionResponseSchema = z.object({ ok: z.literal(true), taskId: IdSchema.optional() });
var GestureSchema = z.enum([
  "Open_Palm",
  "Closed_Fist",
  "Pointing_Up",
  "Thumb_Up",
  "Thumb_Down",
  "Victory",
  "ILoveYou"
]);
var GestureBindingSchema = z.object({
  gesture: GestureSchema,
  actionId: IdSchema,
  holdMs: z.number().int().min(200).max(3e3).default(600)
  // must hold the pose this long
});
var ArtifactKindSchema = z.enum(["markdown", "table", "chart", "html"]);
var ArtifactSchema = z.object({
  id: IdSchema,
  taskId: IdSchema.nullable(),
  workspaceId: IdSchema.nullable(),
  title: z.string().max(200),
  kind: ArtifactKindSchema,
  version: z.number().int().positive(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  /** Where the agent asked to show it. "focus" = bring to front on all devices now. */
  placement: z.enum(["panel", "focus"]).default("panel"),
  pinned: z.boolean().default(false)
});
var ArtifactContentSchema = z.object({
  artifact: ArtifactSchema,
  /** markdown: string; table: {columns, rows}; chart: Vega-Lite spec; html: null (use the /view URL) */
  content: z.unknown()
});
var base = { seq: z.number().int().nonnegative(), at: IsoDateSchema };
var JarvisEventSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("task.updated"), task: TaskSchema }),
  z.object({ ...base, type: z.literal("task.text"), taskId: IdSchema, text: z.string() }),
  // assistant prose, append
  z.object({ ...base, type: z.literal("task.tool"), taskId: IdSchema, toolUseId: z.string(), tool: z.string(), summary: z.string() }),
  z.object({ ...base, type: z.literal("task.tool_result"), taskId: IdSchema, toolUseId: z.string(), ok: z.boolean(), summary: z.string() }),
  z.object({ ...base, type: z.literal("approval.requested"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("approval.resolved"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("artifact.updated"), artifact: ArtifactSchema }),
  z.object({ ...base, type: z.literal("artifact.deleted"), artifactId: IdSchema }),
  z.object({ ...base, type: z.literal("action.ran"), actionId: IdSchema, via: z.enum(["tap", "voice", "gesture"]), ok: z.boolean() }),
  z.object({ ...base, type: z.literal("heartbeat") })
]);
var TaskDetailSchema = z.object({
  task: TaskSchema,
  events: z.array(JarvisEventSchema)
});
var routes = {
  health: "GET /v1/health",
  pair: "POST /v1/pair",
  devices: "GET /v1/devices",
  revokeDevice: "DELETE /v1/devices/:id",
  workspaces: "GET /v1/workspaces",
  listTasks: "GET /v1/tasks",
  createTask: "POST /v1/tasks",
  getTask: "GET /v1/tasks/:id",
  cancelTask: "POST /v1/tasks/:id/cancel",
  listApprovals: "GET /v1/approvals",
  resolveApproval: "POST /v1/approvals/:id",
  events: "GET /v1/events",
  brainSearch: "GET /v1/brain/search",
  brainPage: "GET /v1/brain/pages/:slug",
  listActions: "GET /v1/actions",
  runAction: "POST /v1/actions/:id/run",
  getGestures: "GET /v1/gestures",
  putGestures: "PUT /v1/gestures",
  listArtifacts: "GET /v1/artifacts",
  getArtifact: "GET /v1/artifacts/:id",
  viewArtifact: "GET /v1/artifacts/:id/view",
  patchArtifact: "PATCH /v1/artifacts/:id",
  deleteArtifact: "DELETE /v1/artifacts/:id"
};

// src/http/route-table.ts
var MULTI_SEGMENT_PARAMS = { ":slug": ":slug{.+}" };
function routeOf(key) {
  const [method, path] = routes[key].split(" ");
  const honoPath = Object.entries(MULTI_SEGMENT_PARAMS).reduce((p, [from, to]) => p.replace(from, to), path);
  return { method, path: honoPath };
}

// src/http/validate.ts
var ValidationError = class extends ServiceError {
  constructor(zodError) {
    super(422, ProblemCode.validation, "Validation failed", zodError.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; "));
    this.zodError = zodError;
  }
  zodError;
};
async function jsonBody(c, schema) {
  let raw;
  try {
    raw = await c.req.json();
  } catch {
    throw new ServiceError(400, ProblemCode.badRequest, "Invalid JSON body");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data;
}
function query(c, schema) {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data;
}
function param(c, name, schema) {
  const parsed = schema.safeParse(c.req.param(name));
  if (!parsed.success) throw new ValidationError(parsed.error);
  return parsed.data;
}

// src/http/routes/actions.ts
function registerActions(app, d) {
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

// src/admin/contract.ts
import { z as z2 } from "zod";
var ADMIN_HEADER = "x-jarvis-admin";
var adminRoutes = {
  pairCode: "/_admin/pair-code",
  status: "/_admin/status",
  devices: "/_admin/devices",
  revokeDevice: "/_admin/devices/:id",
  artifactChanged: "/_admin/artifacts/:id/changed"
};
var PairCodeResponseSchema = z2.object({ code: z2.string(), url: z2.string(), expiresAt: z2.string() });
var AdminStatusSchema = z2.object({
  name: z2.string(),
  version: z2.string(),
  pid: z2.number().int(),
  port: z2.number().int(),
  publicUrl: z2.string().nullable(),
  devices: z2.number().int(),
  tasks: z2.object({ running: z2.number().int(), queued: z2.number().int(), total: z2.number().int() }),
  pendingApprovals: z2.number().int(),
  sseClients: z2.number().int()
});
var AdminDeviceListSchema = z2.array(DeviceSchema.omit({ current: true }).extend({ revokedAt: z2.string().nullable() }));
var adminPath = (template, id) => template.replace(":id", encodeURIComponent(IdSchema.parse(id)));

// src/util/crypto.ts
import { createHash, timingSafeEqual } from "crypto";
function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}
function safeEqual(a, b) {
  const da = createHash("sha256").update(a).digest();
  const db = createHash("sha256").update(b).digest();
  return timingSafeEqual(da, db);
}
function digestsEqual(aHex, bHex) {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

// src/http/routes/admin.ts
function requireAdmin(secret) {
  return async (c, next) => {
    const presented = c.req.header(ADMIN_HEADER) ?? "";
    if (!isLoopback(socketAddress(c)) || isProxied(c) || !safeEqual(presented, secret)) {
      return problem(c, 403, ProblemCode.forbidden, "Forbidden");
    }
    return next();
  };
}
function registerAdmin(app, d, info) {
  if (!d.adminSecret) return;
  app.use("/_admin/*", requireAdmin(d.adminSecret));
  app.post(adminRoutes.pairCode, (c) => {
    const { code, expiresAt } = d.pairing.create();
    const body = { code, url: `${info.publicUrl()}/#pair=${code}`, expiresAt: expiresAt.toISOString() };
    return c.json(body);
  });
  app.get(adminRoutes.status, (c) => {
    const all = d.tasks.list({ limit: Number.MAX_SAFE_INTEGER }).items;
    const body = {
      name: d.config.get().name,
      version: d.version,
      pid: process.pid,
      port: info.port(),
      publicUrl: d.config.get().publicUrl,
      devices: d.devices.list().length,
      tasks: {
        running: all.filter((t) => t.status === "running" || t.status === "waiting_approval").length,
        queued: all.filter((t) => t.status === "queued").length,
        total: all.length
      },
      pendingApprovals: d.approvals.list("pending").length,
      sseClients: d.bus.subscriberCount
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
  app.post(adminRoutes.artifactChanged, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.artifacts.announceById(id)) throw notFound(`Artifact ${id}`);
    return c.body(null, 204);
  });
}

// src/http/routes/approvals.ts
import { z as z3 } from "zod";
var ListQuerySchema = z3.object({ status: ApprovalSchema.shape.status.optional() });
function registerApprovals(app, d) {
  const list = routeOf("listApprovals");
  app.on(list.method, list.path, (c) => c.json(d.approvals.list(query(c, ListQuerySchema).status)));
  const resolve9 = routeOf("resolveApproval");
  app.on(resolve9.method, resolve9.path, async (c) => {
    const id = param(c, "id", IdSchema);
    const body = await jsonBody(c, ResolveApprovalRequestSchema);
    const r = d.approvals.resolve(id, body);
    if (r.kind === "not_found") throw notFound(`Approval ${id}`);
    c.set("auditTaskId", r.approval.taskId);
    if (r.kind === "not_pending") throw conflict(`Approval already ${r.approval.status}.`);
    return c.json(r.approval);
  });
}

// src/http/routes/artifacts.ts
import { z as z4 } from "zod";
var ListQuerySchema2 = z4.object({
  taskId: IdSchema.optional(),
  pinned: z4.enum(["true", "false"]).transform((v) => v === "true").optional()
});
var PatchSchema = ArtifactSchema.pick({ pinned: true }).partial().strict();
function registerArtifacts(app, d) {
  const list = routeOf("listArtifacts");
  app.on(list.method, list.path, (c) => c.json(d.artifacts.list(query(c, ListQuerySchema2))));
  const get = routeOf("getArtifact");
  app.on(get.method, get.path, (c) => {
    const id = param(c, "id", IdSchema);
    const a = d.artifacts.get(id);
    if (!a) throw notFound(`Artifact ${id}`);
    return c.json(a);
  });
  const view = routeOf("viewArtifact");
  app.on(view.method, view.path, (c) => {
    const id = param(c, "id", IdSchema);
    const html = d.artifacts.html(id);
    if (html === null) throw notFound(`HTML artifact ${id}`);
    c.header("Content-Security-Policy", ARTIFACT_HTML_CSP);
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", "no-store");
    return c.body(html);
  });
  const patch = routeOf("patchArtifact");
  app.on(patch.method, patch.path, async (c) => {
    const id = param(c, "id", IdSchema);
    const body = await jsonBody(c, PatchSchema);
    const current = d.artifacts.get(id);
    if (!current) throw notFound(`Artifact ${id}`);
    const updated = body.pinned === void 0 ? current.artifact : d.artifacts.setPinned(id, body.pinned);
    if (!updated) throw notFound(`Artifact ${id}`);
    return c.json(updated);
  });
  const del = routeOf("deleteArtifact");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.artifacts.delete(id)) throw notFound(`Artifact ${id}`);
    return c.body(null, 204);
  });
}

// src/http/routes/brain.ts
import { z as z5 } from "zod";

// src/brain/slug.ts
var SEGMENT = "[a-z0-9][a-z0-9._-]*";
var SLUG_RE = new RegExp(`^${SEGMENT}(/${SEGMENT})*$`);
var SLUG_MAX_LENGTH = 200;
var InvalidSlugError = class extends Error {
  name = "InvalidSlugError";
};
function normalizeSlug(input) {
  const slug = input.trim().toLowerCase().replace(/\.md$/, "").replace(/^\/+|\/+$/g, "");
  if (slug.length === 0 || slug.length > SLUG_MAX_LENGTH || !SLUG_RE.test(slug) || slug.split("/").some((s) => s === "." || s === "..")) {
    throw new InvalidSlugError(`Invalid brain slug "${input}" (use lowercase a-z0-9._- segments separated by /)`);
  }
  return slug;
}

// src/http/routes/brain.ts
var SearchQuerySchema = z5.object({
  q: z5.string().min(1).max(500),
  limit: z5.coerce.number().int().min(1).max(BRAIN_SEARCH_MAX_LIMIT).default(BRAIN_SEARCH_DEFAULT_LIMIT)
});
function registerBrain(app, d) {
  const search = routeOf("brainSearch");
  app.on(search.method, search.path, (c) => {
    const q = query(c, SearchQuerySchema);
    return c.json(d.brain.search(q.q, q.limit));
  });
  const page = routeOf("brainPage");
  app.on(page.method, page.path, (c) => {
    const slug = param(c, "slug", BrainPageSchema.shape.slug);
    try {
      const full = d.brain.get(decodeURIComponent(slug));
      if (!full) throw notFound(`Brain page ${slug}`);
      return c.json(full);
    } catch (err) {
      if (err instanceof InvalidSlugError) throw new ServiceError(422, ProblemCode.validation, "Invalid slug", err.message);
      throw err;
    }
  });
}

// src/http/routes/devices.ts
function registerDevices(app, d) {
  const list = routeOf("devices");
  app.on(list.method, list.path, (c) => {
    const me = c.get("device").id;
    return c.json(d.devices.list().map((x) => d.devices.toPublic(x, me)));
  });
  const revoke = routeOf("revokeDevice");
  app.on(revoke.method, revoke.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.devices.revoke(id)) throw notFound(`Device ${id}`);
    d.streams.closeDevice(id);
    return c.body(null, 204);
  });
}

// src/http/routes/events.ts
import { streamSSE } from "hono/streaming";
var LAST_EVENT_ID_HEADER = "last-event-id";
function parseLastEventId(raw) {
  if (raw === void 0 || !/^\d{1,15}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}
var frame = (e) => ({ id: String(e.seq), event: e.type, data: JSON.stringify(e) });
function registerEvents(app, d) {
  const { method, path } = routeOf("events");
  app.on(method, path, (c) => {
    const deviceId = c.get("device").id;
    const lastId = parseLastEventId(c.req.header(LAST_EVENT_ID_HEADER));
    c.header("Cache-Control", "no-store");
    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream) => {
      const queue = [];
      let wake = null;
      const notify = () => {
        wake?.();
        wake = null;
      };
      const unsubscribe = d.bus.subscribe((e) => {
        queue.push(e);
        notify();
      });
      const untrack = d.streams.add(deviceId, () => stream.abort());
      const heartbeat = setInterval(() => {
        queue.push(d.bus.heartbeat());
        notify();
      }, d.heartbeatMs);
      stream.onAbort(() => {
        clearInterval(heartbeat);
        unsubscribe();
        untrack();
        notify();
      });
      let sent = lastId ?? d.bus.lastSeq;
      const backlog = lastId === null ? [d.bus.heartbeat()] : d.bus.since(lastId).events;
      for (const e of backlog) {
        await stream.writeSSE(frame(e));
        if (e.type !== "heartbeat") sent = e.seq;
      }
      while (!stream.aborted) {
        const e = queue.shift();
        if (!e) {
          await new Promise((r) => wake = r);
          continue;
        }
        if (e.type !== "heartbeat" && e.seq <= sent) continue;
        if (e.type !== "heartbeat") sent = e.seq;
        await stream.writeSSE(frame(e));
      }
    });
  });
}

// src/http/routes/gestures.ts
import { z as z6 } from "zod";
var MAX_BINDINGS = GestureBindingSchema.shape.gesture.options.length;
var PutGesturesSchema = z6.array(GestureBindingSchema).max(MAX_BINDINGS);
function registerGestures(app, d) {
  const get = routeOf("getGestures");
  app.on(get.method, get.path, (c) => c.json(d.gestures.get()));
  const put = routeOf("putGestures");
  app.on(put.method, put.path, async (c) => c.json(d.gestures.put(await jsonBody(c, PutGesturesSchema))));
}

// src/http/routes/health.ts
var CLAUDE_ID = "claude-code";
function registerHealth(app, d) {
  const { method, path } = routeOf("health");
  app.on(method, path, async (c) => {
    const cfg = d.config.get();
    const agents = await d.agents.detectAll();
    const claude = agents.find((a) => a.id === CLAUDE_ID);
    const body = {
      ok: true,
      name: cfg.name,
      version: d.version,
      protocol: PROTOCOL_VERSION,
      claude: { available: claude?.available ?? false, detail: claude?.detail },
      agents,
      brain: { enabled: cfg.brain.enabled, pages: d.brain.count() }
    };
    return c.json(body);
  });
}

// src/http/routes/pair.ts
function registerPair(app, d) {
  const { method, path } = routeOf("pair");
  app.on(method, path, async (c) => {
    const ip = clientIp(c);
    c.set("ip", ip);
    if (!d.pairLimiter.hit(ip)) {
      return problem(c, 429, ProblemCode.rateLimited, "Too many pairing attempts", "Try again in a minute.", { "Retry-After": String(d.pairLimiter.retryAfterSeconds(ip)) });
    }
    const body = await jsonBody(c, PairRequestSchema);
    if (!d.pairing.consume(body.code)) {
      return problem(c, 401, ProblemCode.invalidPairCode, "Invalid or expired pairing code", "Run `jarvis pair` on the computer for a fresh code.");
    }
    const { device, token } = d.devices.create(body.deviceName);
    d.audit.write({ event: "device.paired", deviceId: device.id, ip, taskId: null });
    const res = { deviceId: device.id, token, computerName: d.config.get().name };
    return c.json(res, 201);
  });
}

// src/http/routes/tasks.ts
import { bodyLimit } from "hono/body-limit";
import { z as z7 } from "zod";

// src/util/clock.ts
var systemClock = { now: () => Date.now() };
var isoAt = (ms) => new Date(ms).toISOString();
var nowIso = (clock = systemClock) => isoAt(clock.now());

// src/util/fs.ts
import { randomBytes } from "crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "fs";
import { dirname } from "path";
function ensureDir(dir, mode = PRIVATE_DIR_MODE) {
  mkdirSync(dir, { recursive: true, mode });
}
function writeFileAtomic(path, data, mode = PRIVATE_FILE_MODE) {
  ensureDir(dirname(path));
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, data, { mode });
  renameSync(tmp, path);
  try {
    chmodSync(path, mode);
  } catch {
  }
}
function writeJson(path, value, mode = PRIVATE_FILE_MODE) {
  writeFileAtomic(path, JSON.stringify(value, null, 2) + "\n", mode);
}
var CorruptFileError = class extends Error {
  constructor(path, cause) {
    super(`Could not parse ${path}: ${cause.message}`);
    this.path = path;
    this.name = "CorruptFileError";
  }
  path;
};
function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new CorruptFileError(path, err);
  }
}
function fileMode(path) {
  try {
    return statSync(path).mode & 511;
  } catch {
    return null;
  }
}

// src/tasks/idempotency.ts
var InvalidIdempotencyKeyError = class extends Error {
  name = "InvalidIdempotencyKeyError";
};
var IdempotencyStore = class {
  constructor(file, clock = systemClock) {
    this.file = file;
    this.clock = clock;
    this.entries = readJson(file, {});
  }
  file;
  clock;
  entries;
  static validate(key) {
    if (!IDEMPOTENCY_KEY_RE.test(key)) throw new InvalidIdempotencyKeyError("Idempotency-Key must be 1-128 chars of [A-Za-z0-9_.:-]");
  }
  scoped(scope, key) {
    return `${scope}:${key}`;
  }
  lookup(scope, key, body) {
    this.prune();
    const e = this.entries[this.scoped(scope, key)];
    if (!e) return { kind: "miss" };
    return e.bodyHash === sha256Hex(JSON.stringify(body)) ? { kind: "hit", taskId: e.taskId } : { kind: "conflict" };
  }
  remember(scope, key, body, taskId) {
    this.entries[this.scoped(scope, key)] = { taskId, bodyHash: sha256Hex(JSON.stringify(body)), at: this.clock.now() };
    writeJson(this.file, this.entries);
  }
  prune() {
    const cutoff = this.clock.now() - IDEMPOTENCY_TTL_MS;
    for (const [k, e] of Object.entries(this.entries)) if (e.at < cutoff) delete this.entries[k];
  }
};

// src/http/routes/tasks.ts
var ListQuerySchema3 = z7.object({
  workspaceId: IdSchema.optional(),
  status: TaskStatusSchema.optional(),
  cursor: z7.string().max(512).optional(),
  limit: z7.coerce.number().int().min(1).max(TASK_PAGE_MAX).default(TASK_PAGE_DEFAULT)
});
var IDEMPOTENCY_HEADER = "idempotency-key";
function registerTasks(app, d) {
  const list = routeOf("listTasks");
  app.on(list.method, list.path, (c) => c.json(d.tasks.list(query(c, ListQuerySchema3))));
  const create = routeOf("createTask");
  const limit = bodyLimit({
    maxSize: BODY_LIMIT_TASK_BYTES,
    onError: (c) => problem(c, 413, ProblemCode.payloadTooLarge, "Request too large")
  });
  app.on(create.method, create.path, limit, async (c) => {
    const body = await jsonBody(c, CreateTaskRequestSchema);
    const device = c.get("device");
    const key = c.req.header(IDEMPOTENCY_HEADER);
    if (key === void 0) {
      const task2 = d.tasks.create(body, device.id);
      c.set("auditTaskId", task2.id);
      return c.json(task2, 201);
    }
    try {
      IdempotencyStore.validate(key);
    } catch (err) {
      throw new ServiceError(400, ProblemCode.badRequest, "Invalid Idempotency-Key", err.message);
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

// src/http/routes/workspaces.ts
import { existsSync as existsSync2 } from "fs";
import { join } from "path";
function registerWorkspaces(app, d) {
  const { method, path } = routeOf("workspaces");
  app.on(method, path, (c) => {
    const list = d.config.get().workspaces.map((w) => ({
      id: w.id,
      name: w.name,
      path: w.path,
      hasSuperskill: existsSync2(join(w.path, "docs", "superskill"))
    }));
    return c.json(list);
  });
}

// src/http/static.ts
import { existsSync as existsSync3, readFileSync as readFileSync2, statSync as statSync2 } from "fs";
import { extname, join as join2, normalize, resolve, sep } from "path";
var MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".tflite": "application/octet-stream"
};
var IMMUTABLE = "public, max-age=31536000, immutable";
var REVALIDATE = "no-cache";
var HASHED_ASSET_DIR = `${sep}assets${sep}`;
var NO_CACHE_FILES = /* @__PURE__ */ new Set(["index.html", "sw.js", "service-worker.js", "manifest.webmanifest"]);
function safeFile(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const p = resolve(root, "." + normalize("/" + decoded));
  if (p !== root && !p.startsWith(root + sep)) return null;
  return existsSync3(p) && statSync2(p).isFile() ? p : null;
}
function fileResponse(path, root) {
  const rel = path.slice(root.length);
  const name = rel.split(sep).pop() ?? "";
  const cache = NO_CACHE_FILES.has(name) ? REVALIDATE : rel.includes(HASHED_ASSET_DIR) ? IMMUTABLE : REVALIDATE;
  return new Response(readFileSync2(path), {
    headers: { "Content-Type": MIME[extname(path).toLowerCase()] ?? "application/octet-stream", "Cache-Control": cache }
  });
}
function registerStatic(app, appDir) {
  if (!appDir || !existsSync3(join2(appDir, "index.html"))) return;
  const root = resolve(appDir);
  app.get("*", (c, next) => {
    if (c.req.path.startsWith("/v1/") || c.req.path.startsWith("/_admin/")) return next();
    const file = safeFile(root, c.req.path);
    if (file) return fileResponse(file, root);
    if (extname(c.req.path)) return next();
    return fileResponse(join2(root, "index.html"), root);
  });
}

// src/http/app.ts
var PUBLIC_PATHS = /* @__PURE__ */ new Set([routeOf("health").path, routeOf("pair").path]);
var CREATE_TASK_PATH = routeOf("createTask").path;
function createApp(d, admin) {
  const app = new Hono();
  app.onError(errorToProblem);
  app.notFound((c) => problem(c, 404, ProblemCode.notFound, "Not found"));
  app.use("*", securityHeaders);
  app.use("/v1/*", sameOrigin(() => [d.config.get().publicUrl].filter((x) => Boolean(x)).map((u) => new URL(u).origin)));
  app.use("/v1/*", async (c, next) => {
    if (c.req.path === CREATE_TASK_PATH && c.req.method === "POST") return next();
    return bodyLimit2({ maxSize: BODY_LIMIT_DEFAULT_BYTES, onError: (cc) => problem(cc, 413, ProblemCode.payloadTooLarge, "Request too large") })(c, next);
  });
  app.use("/v1/*", auditTrail(d.audit));
  const auth = requireDevice(d.devices, d.authFailureLimiter);
  app.use("/v1/*", async (c, next) => PUBLIC_PATHS.has(c.req.path) ? next() : auth(c, next));
  for (const register of [registerHealth, registerPair, registerDevices, registerWorkspaces, registerTasks, registerApprovals, registerEvents, registerBrain, registerActions, registerGestures, registerArtifacts]) {
    register(app, d);
  }
  registerAdmin(app, d, admin);
  registerStatic(app, d.appDir);
  return app;
}

// src/daemon/container.ts
import { existsSync as existsSync13 } from "fs";
import { fileURLToPath } from "url";

// src/actions/runners/errors.ts
var ActionRejectedError = class extends Error {
  name = "ActionRejectedError";
};

// src/actions/action-service.ts
function toPublicAction(a) {
  return { id: a.id, name: a.name, kind: a.kind, target: a.kind === "task" ? a.task?.prompt ?? a.target : a.target, phrases: a.phrases, confirm: a.confirm };
}
var ActionService = class {
  constructor(config, runners, bus) {
    this.config = config;
    this.runners = runners;
    this.bus = bus;
  }
  config;
  runners;
  bus;
  list() {
    return this.config.get().actions.map(toPublicAction);
  }
  exists(id) {
    return this.config.action(id) !== void 0;
  }
  async run(id, via) {
    const action = this.config.action(id);
    if (!action) throw notFound(`Action ${id}`);
    const runner = this.runners.get(action.kind);
    if (!runner) throw new ServiceError(501, ProblemCode.actionFailed, "Action kind not supported", action.kind);
    try {
      const r = await runner.run(action);
      this.bus.publish({ type: "action.ran", actionId: id, via, ok: true });
      return r.taskId ? { ok: true, taskId: r.taskId } : { ok: true };
    } catch (err) {
      this.bus.publish({ type: "action.ran", actionId: id, via, ok: false });
      if (err instanceof ServiceError) throw err;
      const status = err instanceof ActionRejectedError ? 422 : 502;
      throw new ServiceError(status, ProblemCode.actionFailed, "Action failed", err.message);
    }
  }
};

// src/actions/exec.ts
import { execFile } from "child_process";
var EXEC_TIMEOUT_MS = 15e3;
var execFileExecutor = (cmd) => new Promise((resolve9, reject) => {
  execFile(cmd.file, cmd.args, { timeout: EXEC_TIMEOUT_MS, windowsHide: true, shell: false }, (err, _stdout, stderr) => {
    if (err) reject(new Error(`${cmd.file} failed: ${String(stderr).trim() || err.message}`));
    else resolve9();
  });
});

// src/config/schema.ts
import { hostname } from "os";
import { z as z8 } from "zod";
var WorkspaceConfigSchema = z8.object({
  id: IdSchema,
  name: z8.string().min(1).max(120),
  path: z8.string().min(1)
});
var MediaCommandSchema = z8.enum(["play-pause", "next", "previous", "volume-up", "volume-down", "mute"]);
var ActionTaskSchema = z8.object({
  workspaceId: IdSchema,
  prompt: CreateTaskRequestSchema.shape.prompt,
  mode: TaskModeSchema.default("ask"),
  agent: AgentIdSchema.optional()
});
var ActionConfigSchema = ActionSchema.extend({ task: ActionTaskSchema.optional() }).superRefine((a, ctx) => {
  if (a.kind === "task" && !a.task) ctx.addIssue({ code: z8.ZodIssueCode.custom, message: "task actions need a stored task" });
  if (a.kind === "media" && !MediaCommandSchema.safeParse(a.target).success) {
    ctx.addIssue({ code: z8.ZodIssueCode.custom, message: `media target must be one of ${MediaCommandSchema.options.join(", ")}` });
  }
  if (a.kind === "open-url" && !/^https?:\/\//i.test(a.target)) {
    ctx.addIssue({ code: z8.ZodIssueCode.custom, message: "open-url targets must be http(s) URLs" });
  }
});
var defaultName = () => hostname().split(".")[0] || "computer";
var ConfigSchema = z8.object({
  name: z8.string().min(1).max(64).default(defaultName),
  port: z8.number().int().min(1).max(65535).default(DEFAULT_PORT),
  /** Base URL the phone uses, e.g. https://mybox.tail1234.ts.net (from `tailscale serve`). */
  publicUrl: z8.string().url().nullable().default(null),
  workspaces: z8.array(WorkspaceConfigSchema).default([]),
  actions: z8.array(ActionConfigSchema).default([]),
  defaultAgent: AgentIdSchema.default("claude-code"),
  /** Auto-approve medium-risk tool calls in build mode (edits inside the workspace, test/build/lint). */
  autoApproveMedium: z8.boolean().default(false),
  approvalTimeoutMs: z8.number().int().min(1e4).max(36e5).default(APPROVAL_TIMEOUT_MS),
  /** Optional Claude model id or alias; null = Claude Code's own default. */
  model: z8.string().min(1).nullable().default(null),
  maxTurns: z8.number().int().min(1).max(1e3).default(DEFAULT_MAX_TURNS),
  brain: z8.object({
    enabled: z8.boolean().default(true),
    contextChars: z8.number().int().min(0).max(2e4).default(BRAIN_CONTEXT_CHARS),
    contextPages: z8.number().int().min(0).max(20).default(BRAIN_CONTEXT_PAGES)
  }).default({}),
  agents: z8.object({ gemini: z8.object({ sandbox: z8.boolean().default(false) }).default({}) }).default({}),
  /** Override where the built PWA lives (default: ../jarvis-app/dist next to the daemon). */
  appDir: z8.string().nullable().default(null)
});

// src/actions/os-commands.ts
var UnsupportedPlatformError = class extends Error {
  name = "UnsupportedPlatformError";
};
var WINDOWS_CMD_META = /[&|<>^"%\r\n]/;
function openAppCommand(target, platform) {
  if (platform === "darwin") return { file: "open", args: ["-a", target] };
  if (platform === "linux") return { file: "gtk-launch", args: [target] };
  if (platform === "win32") {
    if (WINDOWS_CMD_META.test(target)) throw new UnsupportedPlatformError("App names with shell metacharacters are not allowed on Windows");
    return { file: "cmd.exe", args: ["/d", "/c", "start", "", target] };
  }
  throw new UnsupportedPlatformError(`open-app is not supported on ${platform}`);
}
function openTargetCommand(target, platform, isUrl) {
  if (platform === "darwin") return { file: "open", args: [target] };
  if (platform === "linux") return { file: "xdg-open", args: [target] };
  if (platform === "win32") return isUrl ? { file: "rundll32.exe", args: ["url.dll,FileProtocolHandler", target] } : { file: "explorer.exe", args: [target] };
  throw new UnsupportedPlatformError(`opening files/URLs is not supported on ${platform}`);
}
var MAC_PLAYER = (verb) => `if application "Spotify" is running then
tell application "Spotify" to ${verb}
else
tell application "Music" to ${verb}
end if`;
var MAC_VOLUME_STEP = 6;
var MAC_MEDIA = {
  "play-pause": MAC_PLAYER("playpause"),
  next: MAC_PLAYER("next track"),
  previous: MAC_PLAYER("previous track"),
  "volume-up": `set volume output volume ((output volume of (get volume settings)) + ${MAC_VOLUME_STEP})`,
  "volume-down": `set volume output volume ((output volume of (get volume settings)) - ${MAC_VOLUME_STEP})`,
  mute: "set volume output muted (not (output muted of (get volume settings)))"
};
var LINUX_VOLUME_STEP = "5%";
var LINUX_MEDIA = {
  "play-pause": { file: "playerctl", args: ["play-pause"] },
  next: { file: "playerctl", args: ["next"] },
  previous: { file: "playerctl", args: ["previous"] },
  "volume-up": { file: "pactl", args: ["set-sink-volume", "@DEFAULT_SINK@", `+${LINUX_VOLUME_STEP}`] },
  "volume-down": { file: "pactl", args: ["set-sink-volume", "@DEFAULT_SINK@", `-${LINUX_VOLUME_STEP}`] },
  mute: { file: "pactl", args: ["set-sink-mute", "@DEFAULT_SINK@", "toggle"] }
};
function mediaCommand(cmd, platform) {
  if (platform === "darwin") return { file: "osascript", args: ["-e", MAC_MEDIA[cmd]] };
  if (platform === "linux") return LINUX_MEDIA[cmd];
  throw new UnsupportedPlatformError(`Media keys are not supported on ${platform} yet (macOS uses osascript, Linux uses playerctl/pactl).`);
}

// src/actions/runners/media.ts
function mediaRunner(exec, platform) {
  return {
    kind: "media",
    async run(action) {
      const cmd = MediaCommandSchema.safeParse(action.target);
      if (!cmd.success) throw new ActionRejectedError(`Unknown media command: ${action.target}`);
      await exec(mediaCommand(cmd.data, platform));
      return {};
    }
  };
}

// src/actions/runners/open-app.ts
function openAppRunner(exec, platform) {
  return {
    kind: "open-app",
    async run(action) {
      await exec(openAppCommand(action.target, platform));
      return {};
    }
  };
}

// src/actions/runners/open-path.ts
import { existsSync as existsSync4, realpathSync } from "fs";
import { resolve as resolve5 } from "path";

// src/security/risk/classify.ts
import { relative as relative2, resolve as resolve3 } from "path";

// src/security/risk/bash.ts
import { homedir } from "os";
import { basename } from "path";

// src/security/risk/paths.ts
import { isAbsolute, relative, resolve as resolve2 } from "path";
var SECRET_FILE_RE = /(^|[\\/])(\.env(\.[^\\/]*)?|\.envrc|\.npmrc|\.pypirc|\.netrc|\.pgpass|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|[^\\/]*\.(pem|key|p12|pfx|keystore|jks)|credentials(\.json)?|secrets?(\.[a-z]+)?|\.git-credentials|service-account[^\\/]*\.json|\.aws[\\/][^\\/]*|\.ssh[\\/][^\\/]*|\.gnupg[\\/][^\\/]*|\.docker[\\/]config\.json|\.kube[\\/]config)$/i;
var SECRET_TEMPLATE_RE = /\.env\.(example|sample|template)$/i;
var CONTROL_FILE_RE = /(^|[\\/])(\.git[\\/](hooks|config)|\.claude[\\/]settings[^\\/]*\.json|\.husky[\\/]|\.github[\\/]workflows[\\/])/i;
var FILE_PATH_KEYS = ["file_path", "path", "notebook_path"];
function isSecretPath(p) {
  return !SECRET_TEMPLATE_RE.test(p) && SECRET_FILE_RE.test(p);
}
function isControlPath(p) {
  return CONTROL_FILE_RE.test(p);
}
function isInside(root, p) {
  const rel = relative(resolve2(root), resolve2(root, p));
  return rel === "" || !rel.startsWith("..") && !isAbsolute(rel);
}
function filePathOf(input) {
  for (const k of FILE_PATH_KEYS) {
    const v = input[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}
function displayPath(workspace, p) {
  const abs = resolve2(workspace, p);
  return isInside(workspace, abs) ? relative(workspace, abs) || "." : abs;
}

// src/security/risk/bash.ts
var HIGH_RULES = [
  { re: /\brm\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\b|--recursive|--force)/, reason: "Recursive or forced delete (rm -r/-f)" },
  { re: /\bfind\b[^|;&]*\s-(delete|exec|execdir|ok)\b/, reason: "find with -delete/-exec" },
  { re: /\bgit\s+push\b/, reason: "git push sends code off this computer" },
  { re: /\bgit\s+reset\s+[^|;&]*--hard\b/, reason: "git reset --hard discards work" },
  { re: /\bgit\s+clean\s+[^|;&]*-[a-zA-Z]*[fdx]/, reason: "git clean deletes untracked files" },
  { re: /\bgit\s+(checkout|restore)\s+[^|;&]*(\s--\s|\s\.(\s|$))/, reason: "git checkout/restore discards local changes" },
  { re: /\bgit\s+branch\s+[^|;&]*-D\b/, reason: "Force-deletes a branch" },
  { re: /\bgit\s+(rebase|filter-branch|filter-repo|update-ref|reflog\s+expire|gc\s+--prune)/, reason: "Rewrites git history" },
  { re: /\bgit\s+stash\s+(drop|clear)\b/, reason: "Drops stashed work" },
  { re: /\b(drop\s+(table|database|schema|index|view)|truncate\s+table)\b/i, reason: "Destructive SQL (DROP/TRUNCATE)" },
  { re: /\bdelete\s+from\s+\w+(?![^;]*\bwhere\b)/i, reason: "DELETE without WHERE" },
  { re: /\b(curl|wget|fetch)\b[^|]*\|\s*(sudo\s+)?(ba|z|k|da|fi)?sh\b/, reason: "Pipes a download into a shell" },
  { re: /\b(base64|xxd)\b[^|]*\|\s*(ba|z)?sh\b/, reason: "Decodes and executes a payload" },
  { re: /\b(curl|wget|nc|ncat|netcat|ssh|scp|sftp|rsync|ftp|telnet|socat)\b/, reason: "Network egress command" },
  { re: /\b(npm|pnpm|yarn|bun)\s+(publish|unpublish|deprecate|owner|token|login|adduser)\b/, reason: "Publishes or changes registry auth" },
  { re: /\b(docker|podman)\s+(push|login|rm|rmi|system\s+prune|volume\s+rm)\b/, reason: "Container push/removal" },
  { re: /\b(gh|glab)\s+(release|repo\s+(delete|create|edit)|secret|auth|api)\b/, reason: "Changes remote repository state" },
  { re: /\bsudo\b|\bdoas\b|\bsu\s+-?\w*/, reason: "Privilege escalation" },
  { re: /\bchmod\s+(-R\s+)?[0-7]*7[0-7]{2}\b|\bchmod\s+-R\b|\bchown\s+-R\b/, reason: "Broad permission change" },
  { re: /\b(mkfs|fdisk|diskutil\s+erase|dd\s+if=)|>\s*\/dev\/(sd|disk|nvme)/, reason: "Disk-level operation" },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: "Fork bomb" },
  { re: /\b(shutdown|reboot|halt|poweroff|killall|pkill)\b|\bkill\s+-9\b/, reason: "Kills processes or stops the machine" },
  { re: /\b(crontab|launchctl|systemctl|schtasks)\b/, reason: "Installs persistent jobs/services" },
  { re: /\b(eval|exec)\s/, reason: "eval/exec of dynamic code" },
  { re: /\b(printenv|env)\s*($|[|;&>])|\bset\s*($|\|)|\bexport\s+-p\b/, reason: "Dumps environment (may contain secrets)" },
  { re: /\bsecurity\s+(find-generic-password|find-internet-password|dump-keychain)\b/, reason: "Reads the keychain" },
  { re: /\bhistory\b|\.(bash|zsh)_history\b/, reason: "Reads shell history" }
];
var LOW_COMMANDS = /* @__PURE__ */ new Set([
  "ls",
  "pwd",
  "cat",
  "head",
  "tail",
  "wc",
  "grep",
  "rg",
  "ag",
  "find",
  "tree",
  "file",
  "stat",
  "du",
  "df",
  "echo",
  "printf",
  "which",
  "whereis",
  "type",
  "date",
  "uname",
  "whoami",
  "basename",
  "dirname",
  "realpath",
  "sort",
  "uniq",
  "cut",
  "tr",
  "diff",
  "cmp",
  "less",
  "more",
  "jq",
  "true",
  "false",
  "test",
  "["
]);
var LOW_GIT = /* @__PURE__ */ new Set(["status", "log", "diff", "show", "branch", "remote", "rev-parse", "ls-files", "blame", "describe", "shortlog", "tag"]);
var GIT_MUTATING_FLAGS_RE = /\s-(d|D|m|M)\b|--delete|--set-url|\badd\b|\bremove\b|\brename\b/;
var IN_PLACE_RE = /(^|\s)(-i|--in-place)\b/;
var VERSION_QUERY_RE = /^(node|npm|pnpm|yarn|bun|deno|python3?|pip3?|go|cargo|rustc|java|ruby|tsc|git|claude|codex|gemini)\s+(-v|--version|version)$/;
var MEDIUM_AUTO_RES = [
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(test|build|lint|typecheck|check|format|fmt|ci)[:\w-]*(\s|$)/,
  /^npx\s+(--no-install\s+)?(vitest|jest|tsc|eslint|prettier|playwright\s+test|biome)(\s|$)/,
  /^(vitest|jest|tsc|eslint|prettier|biome|ruff|black|mypy|pytest|flake8|rubocop|rspec)(\s|$)/,
  /^python3?\s+-m\s+(pytest|unittest|mypy|ruff|black)(\s|$)/,
  /^(go\s+(test|build|vet|fmt)|gofmt|cargo\s+(test|build|check|clippy|fmt)|make\s+(test|build|lint|check)|mvn\s+(test|verify|package)|(\.\/gradlew|gradle)\s+(test|build))(\s|$)/,
  /^git\s+(add|commit|stash(\s+push)?|switch|checkout\s+-b|mv)(\s|$)/,
  /^(mkdir|touch|cp|mv)\s/
];
var SUBSTITUTION_RE = /\$\(|`/;
var SAFE_SINKS_RE = /^(\/dev\/(null|stdout|stderr)|&\d)$/;
function splitCommands(cmd) {
  return cmd.split(/&&|\|\||;|\n|\|/).map((s) => s.trim()).filter(Boolean);
}
function stripEnvPrefix(c) {
  return c.replace(/^(\s*[A-Za-z_][A-Za-z0-9_]*=("[^"]*"|'[^']*'|\S*)\s+)+/, "").replace(/^(command|time|nice)\s+/, "");
}
var unquote = (s) => s.replace(/^["']|["']$/g, "");
function writeTargets(cmd) {
  const redirects = [...cmd.matchAll(/(?:^|[^0-9&>])>>?\s*("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map((m) => unquote(m[1] ?? ""));
  const tees = [...cmd.matchAll(/\btee\s+(?:-a\s+)?("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map((m) => unquote(m[1] ?? ""));
  return [...redirects, ...tees].filter((t) => t && !SAFE_SINKS_RE.test(t));
}
function classifySingle(c) {
  const s = stripEnvPrefix(c);
  const words = s.split(/\s+/);
  const head = basename(words[0] ?? "");
  if (VERSION_QUERY_RE.test(s)) return { risk: "low", auto: true };
  if (head === "git" && LOW_GIT.has(words[1] ?? "") && !GIT_MUTATING_FLAGS_RE.test(s)) return { risk: "low", auto: true };
  if ((LOW_COMMANDS.has(head) || head === "sed") && !IN_PLACE_RE.test(s)) return { risk: "low", auto: true };
  if (MEDIUM_AUTO_RES.some((re) => re.test(s))) return { risk: "medium", auto: true };
  return { risk: "medium", auto: false };
}
function highRiskReason(cmd, workspace) {
  const rule = HIGH_RULES.find((r) => r.re.test(cmd));
  if (rule) return rule.reason;
  const tokens = cmd.split(/[\s;&|<>()"'`=]+/).filter(Boolean);
  if (tokens.some(isSecretPath)) return "Touches a secrets file (.env, keys, credentials)";
  const outside = writeTargets(cmd).find((t) => !isInside(workspace, t.replace(/^~/, homedir())));
  return outside ? `Writes outside the workspace: ${outside}` : null;
}
function classifyBash(command, workspace) {
  const cmd = command.trim();
  const high2 = highRiskReason(cmd, workspace);
  if (high2) return { risk: "high", reason: high2, autoApprovable: false };
  if (SUBSTITUTION_RE.test(cmd)) return { risk: "medium", reason: "Command substitution", autoApprovable: false };
  const parts = splitCommands(cmd).map(classifySingle);
  const auto = parts.every((p) => p.auto);
  const risk = parts.some((p) => p.risk === "medium") || writeTargets(cmd).length > 0 ? "medium" : "low";
  return { risk, autoApprovable: auto, reason: risk === "medium" && !auto ? "Not on the known-safe command list" : void 0 };
}
function bashRememberKey(command) {
  const first = splitCommands(stripEnvPrefix(command.trim()))[0] ?? "";
  return `Bash:${first.split(/\s+/).slice(0, 2).join(" ")}`;
}

// src/util/text.ts
var ELLIPSIS = "...";
function truncate(s, max) {
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - ELLIPSIS.length)) + ELLIPSIS;
}
function oneLine(s, max) {
  return truncate(s.replace(/\s+/g, " ").trim(), max);
}
function titleFromPrompt(prompt) {
  const first = prompt.split(/\r?\n/).find((l) => l.trim().length > 0) ?? prompt;
  return oneLine(first, TITLE_MAX_CHARS) || "Untitled task";
}
var SLUG_DEFAULT_MAX = 48;
function slugify(s, max = SLUG_DEFAULT_MAX) {
  const slug = s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
  return slug || "untitled";
}

// src/security/redact.ts
var R = "[REDACTED]";
var PATTERNS = [
  // PEM private keys
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, R],
  // Authorization headers / bearer tokens
  [/\b(authorization\s*[:=]\s*)(bearer|basic|token)\s+[^\s"'`]+/gi, `$1$2 ${R}`],
  [/\bbearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, `Bearer ${R}`],
  // Well-known token shapes
  [/\bsk-ant-[A-Za-z0-9_-]{10,}/g, R],
  [/\bsk-[A-Za-z0-9_-]{20,}/g, R],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, R],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, R],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/g, R],
  [/\bAKIA[0-9A-Z]{16}\b/g, R],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, R],
  [/\bnpm_[A-Za-z0-9]{30,}/g, R],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, R],
  // JWT
  // URL credentials: scheme://user:pass@host
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, `$1${R}@`],
  // env-like assignments with secret-ish names: FOO_TOKEN=..., export API_KEY="..."
  [
    /\b([A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD|CREDENTIALS?|AUTH|COOKIE|SESSION)[A-Za-z0-9_]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s"'`;&|]+)/gi,
    `$1$2${R}`
  ],
  // CLI flags: --token xyz, --password=xyz, -p xyz is too ambiguous to touch
  [/(--(?:token|password|passwd|secret|api-key|apikey|auth)[= ])("[^"]*"|'[^']*'|\S+)/gi, `$1${R}`]
];
function redactString(s) {
  let out = s;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}
var SECRET_KEY_RE = /(key|token|secret|password|passwd|credential|auth|cookie|session)/i;
function redact(value, depth = 0) {
  if (depth > 20) return "[TRUNCATED]";
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(k) && (typeof v === "string" || typeof v === "number") && String(v).length > 0) {
        out[k] = R;
      } else {
        out[k] = redact(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

// src/security/risk/summary.ts
var SUMMARIZERS = {
  Bash: (_i, str2) => `Run: ${str2("command")}`,
  Edit: (_i, _s, file) => `Edit ${file}`,
  MultiEdit: (_i, _s, file) => `Edit ${file}`,
  Write: (_i, _s, file) => `Write ${file}`,
  NotebookEdit: (_i, _s, file) => `Edit notebook ${file}`,
  Read: (_i, _s, file) => `Read ${file}`,
  Grep: (_i, str2) => `Search code for "${str2("pattern")}"`,
  Glob: (_i, str2) => `Find files ${str2("pattern")}`,
  WebFetch: (_i, str2) => `Fetch ${str2("url")}`,
  WebSearch: (_i, str2) => `Web search: ${str2("query")}`,
  Task: (_i, str2) => `Delegate: ${str2("description") || str2("prompt")}`,
  Agent: (_i, str2) => `Delegate: ${str2("description") || str2("prompt")}`,
  Skill: (_i, str2) => `Use skill ${str2("skill") || str2("command")}`
};
function summarizeTool(tool, input, workspace) {
  const fp = filePathOf(input);
  const file = fp ? displayPath(workspace, fp) : "file";
  const str2 = (k) => typeof input[k] === "string" ? input[k] : "";
  const fn = SUMMARIZERS[tool];
  const text2 = fn ? fn(input, str2, file) : fp ? `${tool} ${file}` : tool;
  return oneLine(redactString(text2), SUMMARY_MAX_CHARS);
}

// src/security/risk/tools.ts
var READ_ONLY_TOOLS = /* @__PURE__ */ new Set([
  "Read",
  "Grep",
  "Glob",
  "LS",
  "NotebookRead",
  "WebSearch",
  "WebFetch",
  "TodoWrite",
  "TodoRead",
  "Skill",
  "ToolSearch",
  "ListMcpResourcesTool",
  "ReadMcpResourceTool",
  "BashOutput",
  "ExitPlanMode"
]);
var DELEGATING_TOOLS = /* @__PURE__ */ new Set(["Task", "Agent"]);
var FILE_WRITE_TOOLS = /* @__PURE__ */ new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
var ASK_MODE_TOOLS = ["Read", "Grep", "Glob", "WebSearch", "WebFetch", "Skill", "TodoWrite"];
var JARVIS_MCP_SERVER = "jarvis";
var JARVIS_MCP_PREFIX = `mcp__${JARVIS_MCP_SERVER}__`;

// src/security/risk/classify.ts
var high = (reason, rememberKey) => ({ risk: "high", reason, autoApprovable: false, rememberKey });
function classifyFileWrite(tool, fp, workspace) {
  if (!fp) return high("Write without a path", `${tool}#nopath`);
  const abs = resolve3(workspace, fp);
  if (isSecretPath(abs)) return high("Writes a secrets file", `${tool}#${abs}`);
  if (!isInside(workspace, abs)) return high("Writes outside the workspace", `${tool}#${abs}`);
  if (isControlPath(abs)) return high("Changes git hooks, CI workflows or Claude permissions", `${tool}#${abs}`);
  const dir = relative2(workspace, resolve3(abs, "..")) || ".";
  const family = tool === "MultiEdit" ? "Edit" : tool;
  return { risk: "medium", autoApprovable: true, rememberKey: `${family}:${dir}` };
}
function classifyRead(tool, fp, workspace) {
  if (fp && isSecretPath(resolve3(workspace, fp))) return high("Reads a secrets file (contents would leave this computer)", `${tool}#${fp}`);
  if (fp && !isInside(workspace, fp)) return { risk: "medium", reason: "Reads outside the workspace", autoApprovable: false, rememberKey: `${tool}:outside` };
  return { risk: "low", autoApprovable: true, rememberKey: tool };
}
function verdictFor(tool, input, workspace) {
  const fp = filePathOf(input);
  if (tool === "Bash") {
    const command = typeof input.command === "string" ? input.command : "";
    const r = classifyBash(command, workspace);
    return { ...r, rememberKey: r.risk === "high" ? `Bash#${sha256Hex(command)}` : bashRememberKey(command) };
  }
  if (FILE_WRITE_TOOLS.has(tool)) return classifyFileWrite(tool, fp, workspace);
  if (READ_ONLY_TOOLS.has(tool) || DELEGATING_TOOLS.has(tool)) return classifyRead(tool, fp, workspace);
  if (tool.startsWith(JARVIS_MCP_PREFIX)) return { risk: "low", autoApprovable: true, rememberKey: tool };
  const reason = tool.startsWith("mcp__") ? "MCP tool from your agent configuration" : "Unknown tool";
  return { risk: "medium", reason, autoApprovable: false, rememberKey: tool };
}
function classify(tool, input, workspace) {
  return { ...verdictFor(tool, input, workspace), summary: summarizeTool(tool, input, workspace) };
}

// src/security/risk/policy.ts
import { resolve as resolve4 } from "path";
var CLASSIFY = { action: "classify" };
var PLAN_WRITE_ROOT = ["docs", "superskill"];
var askRule = (tool) => {
  if (ASK_MODE_TOOLS.includes(tool) || tool === "LS" || tool === "ToolSearch" || tool.startsWith(JARVIS_MCP_PREFIX)) return CLASSIFY;
  return { action: "deny", reason: `Ask mode is read-only; ${tool} is not available. Answer from what you can read.` };
};
var planRule = (tool, input, workspace) => {
  if (FILE_WRITE_TOOLS.has(tool)) {
    const fp = filePathOf(input);
    if (fp && isInside(resolve4(workspace, ...PLAN_WRITE_ROOT), resolve4(workspace, fp))) return CLASSIFY;
    return { action: "deny", reason: "Plan mode may only write under docs/superskill/. Do not edit code; describe the change in the plan instead." };
  }
  if (tool !== "Bash") return CLASSIFY;
  const command = typeof input.command === "string" ? input.command : "";
  if (classifyBash(command, workspace).risk === "low") return CLASSIFY;
  return { action: "deny", reason: "Plan mode allows only read-only shell commands (ls, cat, git status/log/diff, grep...)." };
};
var RULES = {
  ask: askRule,
  plan: planRule,
  build: () => CLASSIFY
};
function modePolicy(mode, tool, input, workspace) {
  return RULES[mode](tool, input, workspace);
}

// src/actions/runners/open-path.ts
function openPathRunner(exec, platform, workspaces) {
  return {
    kind: "open-path",
    async run(action) {
      const abs = resolve5(action.target);
      if (!existsSync4(abs)) throw new ActionRejectedError(`Path does not exist: ${abs}`);
      const real = realpathSync(abs);
      const allowed = workspaces().some((w) => existsSync4(w.path) && isInside(realpathSync(w.path), real));
      if (!allowed) throw new ActionRejectedError("open-path targets must be inside a configured workspace");
      await exec(openTargetCommand(real, platform, false));
      return {};
    }
  };
}

// src/actions/runners/open-url.ts
var ALLOWED_PROTOCOLS = /* @__PURE__ */ new Set(["http:", "https:"]);
function openUrlRunner(exec, platform) {
  return {
    kind: "open-url",
    async run(action) {
      let url;
      try {
        url = new URL(action.target);
      } catch {
        throw new ActionRejectedError(`Not a valid URL: ${action.target}`);
      }
      if (!ALLOWED_PROTOCOLS.has(url.protocol)) throw new ActionRejectedError("Only http(s) URLs can be opened");
      await exec(openTargetCommand(url.href, platform, true));
      return {};
    }
  };
}

// src/actions/runners/task.ts
var ACTION_TASK_CREATOR = "local";
function taskRunner(createTask) {
  return {
    kind: "task",
    async run(action) {
      if (!action.task) throw new ActionRejectedError("Task action has no stored task");
      const { workspaceId, prompt, mode, agent } = action.task;
      const task = createTask({ workspaceId, prompt, mode, agent, source: "text" }, ACTION_TASK_CREATOR);
      return { taskId: task.id };
    }
  };
}

// src/actions/runners/index.ts
function builtinRunners(d) {
  const runners = [
    openAppRunner(d.exec, d.platform),
    openUrlRunner(d.exec, d.platform),
    openPathRunner(d.exec, d.platform, d.workspaces),
    mediaRunner(d.exec, d.platform),
    taskRunner(d.createTask)
  ];
  return new Map(runners.map((r) => [r.kind, r]));
}

// src/mcp/tool-def.ts
import { z as z9 } from "zod";
function defineTool(def) {
  const schema = z9.object(def.shape);
  return {
    name: def.name,
    description: def.description,
    shape: def.shape,
    async run(args, ctx) {
      const parsed = schema.safeParse(args);
      if (!parsed.success) return { text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}`, isError: true };
      try {
        return await def.handler(parsed.data, ctx);
      } catch (err) {
        return { text: err.message, isError: true };
      }
    }
  };
}
function toCallToolResult(out) {
  return { content: [{ type: "text", text: out.text }], ...out.isError ? { isError: true } : {} };
}

// src/agents/claude-detect.ts
import { existsSync as existsSync5, readFileSync as readFileSync3 } from "fs";
import { createRequire } from "module";
import { homedir as homedir2 } from "os";
import { join as join3 } from "path";
var SDK_PACKAGE = "@anthropic-ai/claude-agent-sdk";
function findClaudeBinary() {
  const require2 = createRequire(import.meta.url);
  const { platform, arch } = process;
  const ext = platform === "win32" ? ".exe" : "";
  const candidates = platform === "linux" ? [`${SDK_PACKAGE}-linux-${arch}`, `${SDK_PACKAGE}-linux-${arch}-musl`] : [`${SDK_PACKAGE}-${platform}-${arch}`];
  for (const pkg of candidates) {
    try {
      const p = require2.resolve(`${pkg}/claude${ext}`);
      if (existsSync5(p)) return p;
    } catch {
    }
  }
  return null;
}
var ENV_AUTH = [
  ["ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY is set"],
  ["CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN is set"],
  ["CLAUDE_CODE_USE_BEDROCK", "Amazon Bedrock configured"],
  ["CLAUDE_CODE_USE_VERTEX", "Google Vertex AI configured"],
  ["CLAUDE_CODE_USE_FOUNDRY", "Microsoft Foundry configured"]
];
function claudeAuthHint(env = process.env, home = homedir2()) {
  const fromEnv = ENV_AUTH.find(([k]) => env[k]);
  if (fromEnv) return { signedIn: true, detail: fromEnv[1] };
  if (existsSync5(join3(home, ".claude", ".credentials.json"))) return { signedIn: true, detail: "Claude Code credentials found" };
  try {
    const j = JSON.parse(readFileSync3(join3(home, ".claude.json"), "utf8"));
    if (j.oauthAccount) return { signedIn: true, detail: "Claude Code account found (~/.claude.json)" };
  } catch {
  }
  return { signedIn: null, detail: "No Claude sign-in found. Run `claude` once and /login (or set ANTHROPIC_API_KEY)." };
}

// src/agents/claude-mapper.ts
function blockText(b) {
  return b.type === "text" && typeof b.text === "string" ? b.text : "";
}
function toolResultText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map(blockText).filter(Boolean).join("\n");
}
function mapAssistant(content, isSubagent) {
  const out = [];
  for (const block of content) {
    const text2 = blockText(block);
    if (text2.trim() && !isSubagent) out.push({ kind: "text", text: text2 });
    if (block.type === "tool_use") {
      out.push({ kind: "tool", toolUseId: String(block.id), tool: String(block.name), input: block.input ?? {} });
    }
  }
  return out;
}
function mapToolResults(content) {
  if (!Array.isArray(content)) return [];
  return content.filter((b) => b.type === "tool_result").map((b) => ({ kind: "tool_result", toolUseId: String(b.tool_use_id), ok: b.is_error !== true, summary: toolResultText(b.content) }));
}
var FAILURE_TEXT = {
  error_max_turns: "Stopped: reached the max turn limit.",
  error_max_budget_usd: "Stopped: reached the budget limit."
};
function mapResult(msg) {
  const usage = {
    inputTokens: msg.usage.input_tokens,
    outputTokens: msg.usage.output_tokens,
    costUsd: msg.total_cost_usd,
    durationMs: msg.duration_ms
  };
  if (msg.subtype === "success") {
    if (!msg.is_error) return { kind: "result", ok: true, text: msg.result, usage };
    return { kind: "result", ok: false, text: msg.result, error: msg.result || "Claude reported an error.", usage };
  }
  const error = FAILURE_TEXT[msg.subtype] ?? (msg.errors.join("; ") || `Claude run failed (${msg.subtype}).`);
  return { kind: "result", ok: false, text: "", error, usage };
}
function mapClaudeMessage(msg) {
  switch (msg.type) {
    case "system":
      return msg.subtype === "init" ? [{ kind: "session", sessionId: msg.session_id }] : [];
    case "assistant":
      return mapAssistant(msg.message.content ?? [], msg.parent_tool_use_id !== null);
    case "user":
      return mapToolResults(msg.message.content);
    case "result":
      return [mapResult(msg)];
    default:
      return [];
  }
}

// src/agents/claude.ts
var HOOK_TIMEOUT_SECONDS = 3600;
var ERROR_TAIL_LINES = 3;
function buildPrompt(input) {
  if (input.attachments.length === 0) return input.prompt;
  const message = {
    type: "user",
    parent_tool_use_id: null,
    message: {
      role: "user",
      content: [
        ...input.attachments.map((a) => ({ type: "image", source: { type: "base64", media_type: a.mediaType, data: a.dataBase64 } })),
        { type: "text", text: input.prompt }
      ]
    }
  };
  return (async function* () {
    yield message;
  })();
}
var ClaudeCodeAdapter = class {
  constructor(loadSdk = () => import("@anthropic-ai/claude-agent-sdk")) {
    this.loadSdk = loadSdk;
  }
  loadSdk;
  id = "claude-code";
  name = "Claude Code";
  supportsApprovals = true;
  supportsResume = true;
  async detect() {
    const bin = findClaudeBinary();
    const auth = claudeAuthHint();
    const detail = bin ? auth.detail : "Claude Agent SDK native binary not found for this platform (reinstall the daemon's dependencies).";
    return { id: this.id, name: this.name, available: bin !== null && auth.signedIn !== false, detail, supportsApprovals: true, supportsResume: true };
  }
  /**
   * PreToolUse hook: runs for EVERY tool call (even ones the user's settings auto-allow),
   * so mode policy, risk classification and phone approvals always apply.
   */
  guardHook(input, signal) {
    return async (hookInput) => {
      if (hookInput.hook_event_name !== "PreToolUse") return {};
      const toolInput = hookInput.tool_input ?? {};
      const d = await input.canUseTool(hookInput.tool_name, toolInput, { signal, toolUseId: hookInput.tool_use_id });
      const permissionDecision = d.behavior === "allow" ? "allow" : "deny";
      const permissionDecisionReason = d.behavior === "allow" ? "Approved by Jarvis." : d.message ?? "Denied by Jarvis.";
      return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason } };
    };
  }
  buildOptions(sdk, input, abortController, onStderr) {
    const jarvisServer = sdk.createSdkMcpServer({
      name: JARVIS_MCP_SERVER,
      version: VERSION,
      tools: input.tools.list.map((t) => sdk.tool(t.name, t.description, t.shape, async (args) => toCallToolResult(await t.run(args, input.tools.ctx))))
    });
    const options = {
      cwd: input.cwd,
      abortController,
      permissionMode: "default",
      canUseTool: async (toolName, toolInput, { signal, toolUseID }) => {
        const d = await input.canUseTool(toolName, toolInput, { signal, toolUseId: toolUseID });
        return d.behavior === "allow" ? { behavior: "allow", updatedInput: toolInput } : { behavior: "deny", message: d.message ?? "Denied by Jarvis." };
      },
      hooks: { PreToolUse: [{ hooks: [this.guardHook(input, abortController.signal)], timeout: HOOK_TIMEOUT_SECONDS }] },
      // user + project + local settings: CLAUDE.md and the installed superskill skill are available.
      settingSources: ["user", "project", "local"],
      systemPrompt: { type: "preset", preset: "claude_code", append: input.systemAppend },
      tools: input.mode === "ask" ? [...ASK_MODE_TOOLS] : { type: "preset", preset: "claude_code" },
      mcpServers: { [JARVIS_MCP_SERVER]: jarvisServer },
      maxTurns: input.maxTurns,
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: `jarvis-daemon/${VERSION}` },
      stderr: onStderr
    };
    if (input.resumeSessionId) options.resume = input.resumeSessionId;
    if (input.model) options.model = input.model;
    return options;
  }
  async *run(input) {
    const sdk = await this.loadSdk();
    const abortController = new AbortController();
    const onAbort = () => abortController.abort();
    if (input.signal.aborted) abortController.abort();
    input.signal.addEventListener("abort", onAbort, { once: true });
    const stderr = [];
    const options = this.buildOptions(sdk, input, abortController, (s) => {
      stderr.push(s);
      if (stderr.length > STDERR_TAIL_LINES) stderr.shift();
    });
    let sawResult = false;
    try {
      for await (const msg of sdk.query({ prompt: buildPrompt(input), options })) {
        for (const ev of mapClaudeMessage(msg)) {
          sawResult ||= ev.kind === "result";
          yield ev;
        }
      }
      if (!sawResult) yield { kind: "result", ok: false, text: "", error: input.signal.aborted ? "Cancelled." : "Claude ended without a result." };
    } catch (err) {
      const tail = stderr.join("").trim().split("\n").slice(-ERROR_TAIL_LINES).join(" | ");
      const error = input.signal.aborted ? "Cancelled." : `${err.message}${tail ? ` (${tail})` : ""}`;
      yield { kind: "result", ok: false, text: "", error };
    } finally {
      input.signal.removeEventListener("abort", onAbort);
    }
  }
};

// src/agents/codex.ts
import { existsSync as existsSync6 } from "fs";
import { homedir as homedir3 } from "os";
import { join as join6 } from "path";

// src/agents/cli-adapter.ts
import { spawn } from "child_process";
import { createInterface } from "readline";

// src/util/which.ts
import { accessSync, constants } from "fs";
import { delimiter, join as join4 } from "path";
function findOnPath(cmd, env = process.env) {
  const exts = process.platform === "win32" ? (env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join4(dir, cmd + ext);
      try {
        accessSync(p, constants.X_OK);
        return p;
      } catch {
      }
    }
  }
  return null;
}

// src/agents/attachments.ts
import { join as join5 } from "path";
var EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
var WORKSPACE_TMP_DIR = [".jarvis", "tmp"];
function materializeAttachments(cwd, taskId, attachments) {
  if (attachments.length === 0) return "";
  const lines = attachments.map((a, i) => {
    const rel = join5(...WORKSPACE_TMP_DIR, `${taskId}-${i + 1}.${EXTENSIONS[a.mediaType]}`);
    writeFileAtomic(join5(cwd, rel), Buffer.from(a.dataBase64, "base64"));
    return `- ${rel}${a.caption ? ` (${a.caption})` : ""}`;
  });
  return `The user attached ${attachments.length} image(s); look at them:
${lines.join("\n")}

`;
}

// src/agents/cli-adapter.ts
var newRunState = () => ({ text: [], usage: {}, error: null, outcome: null, announced: /* @__PURE__ */ new Set() });
var ERROR_TAIL_LINES2 = 3;
var CliAgentAdapter = class {
  supportsApprovals = false;
  supportsResume = true;
  experimental = false;
  /** Extra availability check (auth files etc.); null = unknown. */
  authOk() {
    return null;
  }
  resolveBinary() {
    return findOnPath(this.binary);
  }
  async detect() {
    const bin = this.resolveBinary();
    const base2 = { id: this.id, name: this.name, supportsApprovals: false, supportsResume: this.supportsResume };
    const tag = this.experimental ? " (experimental)" : "";
    if (!bin) return { ...base2, available: false, detail: `\`${this.binary}\` not found on PATH${tag}` };
    const auth = this.authOk();
    const detail = auth === false ? `found at ${bin}, but not signed in${tag}` : `found at ${bin}${tag}`;
    return { ...base2, available: auth !== false, detail };
  }
  /** Non-Claude CLIs get Jarvis context and attachment paths inline in the prompt. */
  composePrompt(input) {
    const images = materializeAttachments(input.cwd, input.taskId, input.attachments);
    const context = input.systemAppend.trim() ? `<jarvis_context>
${input.systemAppend.trim()}
</jarvis_context>

` : "";
    return `${context}${images}${input.prompt}`;
  }
  async *run(input) {
    const bin = this.resolveBinary();
    if (!bin) {
      yield { kind: "result", ok: false, text: "", error: `${this.name} CLI (\`${this.binary}\`) is not installed or not on PATH.` };
      return;
    }
    yield* this.spawnAndStream(this.command(input, bin, this.composePrompt(input)), input);
  }
  /** Parse recorded JSONL output (used by tests and by spawnAndStream). */
  mapOutput(lines, state = newRunState()) {
    const out = [];
    for (const line of lines) out.push(...this.mapRawLine(line, state));
    return out;
  }
  mapRawLine(line, state) {
    const t = line.trim();
    if (!t.startsWith("{")) return [];
    try {
      return this.mapLine(JSON.parse(t), state);
    } catch {
      return [];
    }
  }
  async *spawnAndStream(cmd, input) {
    const started = Date.now();
    const child = spawn(cmd.bin, cmd.args, { cwd: input.cwd, env: process.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stderr = [];
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d) => {
      stderr.push(d);
      if (stderr.length > STDERR_TAIL_LINES) stderr.shift();
    });
    const kill = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), CHILD_KILL_GRACE_MS).unref();
    };
    input.signal.addEventListener("abort", kill, { once: true });
    child.stdin.end(cmd.stdin ?? void 0);
    const exit = new Promise((resolve9) => {
      child.on("close", resolve9);
      child.on("error", (err) => {
        stderr.push(err.message);
        resolve9(null);
      });
    });
    const state = newRunState();
    try {
      for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
        yield* this.mapRawLine(line, state);
      }
      yield this.finish(state, await exit, stderr.join(""), input.signal.aborted, Date.now() - started);
    } finally {
      input.signal.removeEventListener("abort", kill);
      if (child.exitCode === null) kill();
    }
  }
  finish(state, code, stderr, aborted, elapsedMs) {
    const usage = { ...state.usage, durationMs: state.usage.durationMs ?? elapsedMs };
    const text2 = state.text.join("").trim();
    if (aborted) return { kind: "result", ok: false, text: text2, error: "Cancelled.", usage };
    if (code === 0 && state.outcome !== "failure") return { kind: "result", ok: true, text: text2, usage };
    const tail = stderr.trim().split("\n").slice(-ERROR_TAIL_LINES2).join(" | ");
    return { kind: "result", ok: false, text: text2, error: state.error ?? (tail || `${this.name} exited with code ${code}`), usage };
  }
};
var str = (v) => typeof v === "string" ? v : "";
var num = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
var obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};

// src/agents/codex.ts
var SANDBOX = {
  ask: "read-only",
  plan: "workspace-write",
  build: "workspace-write"
};
var ITEM_TOOLS = {
  command_execution: (i) => ({ tool: "Bash", input: { command: str(i.command) } }),
  file_change: (i) => {
    const changes = Array.isArray(i.changes) ? i.changes.map(obj) : [];
    return { tool: "Edit", input: { file_path: str(changes[0]?.path), changes } };
  },
  mcp_tool_call: (i) => ({ tool: `mcp__${str(i.server)}__${str(i.tool)}`, input: obj(i.arguments) }),
  web_search: (i) => ({ tool: "WebSearch", input: { query: str(i.query) } })
};
function itemOk(item) {
  if (item.type === "command_execution") return num(item.exit_code) === 0;
  return str(item.status) !== "failed";
}
var CodexAdapter = class extends CliAgentAdapter {
  id = "codex";
  name = "OpenAI Codex";
  binary = "codex";
  authOk() {
    const home = process.env.CODEX_HOME ?? join6(homedir3(), ".codex");
    return Boolean(process.env.OPENAI_API_KEY) || existsSync6(join6(home, "auth.json"));
  }
  command(input, bin, prompt) {
    const sandbox = SANDBOX[input.mode];
    const common = ["--json", "--skip-git-repo-check", "-c", `sandbox_mode="${sandbox}"`, "-c", 'approval_policy="never"'];
    if (input.model) common.push("-m", input.model);
    const args = input.resumeSessionId ? ["exec", "resume", ...common, input.resumeSessionId, "-"] : ["exec", ...common, "-s", sandbox, "-C", input.cwd, "-"];
    return { bin, args, stdin: prompt };
  }
  mapLine(o, state) {
    switch (o.type) {
      case "thread.started":
        return [{ kind: "session", sessionId: str(o.thread_id) }];
      case "item.started":
      case "item.completed":
        return this.mapItem(obj(o.item), o.type === "item.completed", state);
      case "turn.completed": {
        const u = obj(o.usage);
        state.usage = { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) };
        state.outcome = "success";
        return [];
      }
      case "turn.failed":
        state.error = str(obj(o.error).message) || "Codex turn failed.";
        state.outcome = "failure";
        return [];
      case "error":
        state.error = str(o.message) || state.error;
        return [];
      default:
        return [];
    }
  }
  mapItem(item, completed, state) {
    const id = str(item.id);
    const type = str(item.type);
    if (type === "agent_message") {
      if (!completed) return [];
      const text2 = str(item.text);
      state.text.push(text2, "\n\n");
      return [{ kind: "text", text: text2 }];
    }
    if (type === "error") {
      state.error = str(item.message);
      return [];
    }
    const view = ITEM_TOOLS[type];
    if (!view) return [];
    const out = [];
    if (!state.announced.has(id)) {
      state.announced.add(id);
      out.push({ kind: "tool", toolUseId: id, ...view(item) });
    }
    if (completed) out.push({ kind: "tool_result", toolUseId: id, ok: itemOk(item), summary: str(item.aggregated_output) || str(item.status) });
    return out;
  }
};

// src/agents/gemini.ts
import { existsSync as existsSync7 } from "fs";
import { homedir as homedir4 } from "os";
import { join as join7 } from "path";
var APPROVAL_MODE = {
  ask: "plan",
  plan: "auto_edit",
  build: "auto_edit"
};
var GeminiAdapter = class extends CliAgentAdapter {
  constructor(opts = { sandbox: () => false }) {
    super();
    this.opts = opts;
  }
  opts;
  id = "gemini";
  name = "Gemini CLI";
  binary = "gemini";
  authOk() {
    const env = process.env;
    if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.GOOGLE_GENAI_USE_VERTEXAI) return true;
    return existsSync7(join7(homedir4(), ".gemini", "oauth_creds.json")) ? true : null;
  }
  command(input, bin, prompt) {
    const args = ["-p", prompt, "-o", "stream-json", "--approval-mode", APPROVAL_MODE[input.mode]];
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    if (input.model) args.push("-m", input.model);
    if (this.opts.sandbox()) args.push("--sandbox");
    return { bin, args, stdin: null };
  }
  mapLine(o, state) {
    switch (o.type) {
      case "init":
        return [{ kind: "session", sessionId: str(o.session_id) }];
      case "message": {
        if (o.role !== "assistant") return [];
        const text2 = str(o.content);
        state.text.push(text2);
        return text2 ? [{ kind: "text", text: text2 }] : [];
      }
      case "tool_use":
        return [{ kind: "tool", toolUseId: str(o.tool_id), tool: str(o.tool_name), input: obj(o.parameters) }];
      case "tool_result": {
        const ok = o.status === "success";
        const summary = ok ? str(o.output) : str(obj(o.error).message) || "Tool error";
        return [{ kind: "tool_result", toolUseId: str(o.tool_id), ok, summary }];
      }
      case "error":
        if (o.severity === "error") state.error = str(o.message);
        return [];
      case "result": {
        const stats = obj(o.stats);
        state.usage = { inputTokens: num(stats.input_tokens), outputTokens: num(stats.output_tokens), durationMs: num(stats.duration_ms) };
        state.outcome = o.status === "success" ? "success" : "failure";
        return [];
      }
      default:
        return [];
    }
  }
};

// src/agents/opencode.ts
var READ_ONLY_AGENT = "plan";
var OpencodeAdapter = class extends CliAgentAdapter {
  id = "opencode";
  name = "opencode";
  binary = "opencode";
  experimental = true;
  command(input, bin, prompt) {
    const args = ["run", "--format", "json", "--dir", input.cwd];
    if (input.mode === "ask") args.push("--agent", READ_ONLY_AGENT);
    if (input.resumeSessionId) args.push("--session", input.resumeSessionId);
    if (input.model) args.push("-m", input.model);
    args.push(prompt);
    return { bin, args, stdin: null };
  }
  mapLine(o, state) {
    const out = [];
    const sessionId = str(o.sessionID);
    if (sessionId && !state.announced.has(`session:${sessionId}`)) {
      state.announced.add(`session:${sessionId}`);
      out.push({ kind: "session", sessionId });
    }
    const part = obj(o.part);
    switch (o.type) {
      case "text":
        state.text.push(str(part.text), "\n\n");
        out.push({ kind: "text", text: str(part.text) });
        break;
      case "tool_use":
        out.push(...this.mapTool(part));
        break;
      case "step_finish":
        this.addUsage(part, state);
        break;
      case "error":
        state.error = str(obj(obj(o.error).data).message) || str(obj(o.error).name) || "opencode error";
        state.outcome = "failure";
        break;
    }
    return out;
  }
  mapTool(part) {
    const st = obj(part.state);
    const id = str(part.callID) || str(part.id);
    const ok = st.status === "completed";
    return [
      { kind: "tool", toolUseId: id, tool: str(part.tool), input: obj(st.input) },
      { kind: "tool_result", toolUseId: id, ok, summary: ok ? str(st.output) || str(st.title) : str(st.error) }
    ];
  }
  addUsage(part, state) {
    const tokens = obj(part.tokens);
    state.usage = {
      inputTokens: (state.usage.inputTokens ?? 0) + (num(tokens.input) ?? 0),
      outputTokens: (state.usage.outputTokens ?? 0) + (num(tokens.output) ?? 0),
      costUsd: (state.usage.costUsd ?? 0) + (num(part.cost) ?? 0)
    };
  }
};

// src/agents/index.ts
function builtinAdapters(config) {
  return [
    new ClaudeCodeAdapter(),
    new CodexAdapter(),
    new GeminiAdapter({ sandbox: () => config().agents.gemini.sandbox }),
    new OpencodeAdapter()
  ];
}

// src/agents/registry.ts
var UnknownAgentError = class extends Error {
  name = "UnknownAgentError";
};
var AgentRegistry = class {
  constructor(adapters, defaultId) {
    this.defaultId = defaultId;
    for (const a of adapters) this.adapters.set(a.id, a);
  }
  defaultId;
  adapters = /* @__PURE__ */ new Map();
  get(id) {
    const a = this.adapters.get(id);
    if (!a) throw new UnknownAgentError(`Agent "${id}" is not available in this daemon`);
    return a;
  }
  has(id) {
    return this.adapters.has(id);
  }
  /** The requested agent, else the configured default. */
  select(requested) {
    return this.get(requested ?? this.defaultId());
  }
  async detectAll() {
    const def = this.defaultId();
    return Promise.all([...this.adapters.values()].map(async (a) => ({ ...await a.detect(), isDefault: a.id === def })));
  }
};

// src/util/id.ts
import { randomBytes as randomBytes2 } from "crypto";
var ID_RANDOM_BYTES = 9;
var newId = (prefix) => `${prefix}_${randomBytes2(ID_RANDOM_BYTES).toString("base64url")}`;

// src/approvals/approvals.ts
var DENY_DEFAULT = "The user denied this action from their phone.";
var EXPIRED = "Approval expired (no answer from the phone in time).";
var CANCELLED = "Task was cancelled.";
var ApprovalManager = class {
  constructor(deps) {
    this.deps = deps;
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
  }
  deps;
  pending = /* @__PURE__ */ new Map();
  recent = [];
  remembered = /* @__PURE__ */ new Map();
  clock;
  newId;
  isRemembered(taskId, key) {
    return this.remembered.get(taskId)?.has(key) ?? false;
  }
  request(req) {
    const created = this.clock.now();
    const timeout = this.deps.timeoutMs();
    const c = req.classification;
    const approval = {
      id: this.newId("a"),
      taskId: req.taskId,
      tool: req.tool,
      summary: c.summary,
      input: redact(req.input),
      risk: c.risk,
      reason: c.reason,
      createdAt: isoAt(created),
      expiresAt: isoAt(created + timeout),
      status: "pending"
    };
    return new Promise((settle) => {
      const timer = setTimeout(() => this.finish(approval.id, "expired", { allowed: false, message: EXPIRED }, false), timeout);
      timer.unref();
      this.pending.set(approval.id, { approval, rememberKey: c.rememberKey, settle, timer });
      this.deps.bus.publish({ type: "approval.requested", approval });
      this.deps.onChange?.(req.taskId);
      req.signal?.addEventListener("abort", () => this.finish(approval.id, "denied", { allowed: false, message: CANCELLED }, false), { once: true });
    });
  }
  resolve(id, body) {
    if (!this.pending.has(id)) {
      const done = this.recent.find((a) => a.id === id);
      return done ? { kind: "not_pending", approval: done } : { kind: "not_found" };
    }
    const allowed = body.decision === "allow";
    const outcome = allowed ? { allowed } : { allowed, message: body.message?.trim() || DENY_DEFAULT };
    const approval = this.finish(id, allowed ? "allowed" : "denied", outcome, allowed && body.remember);
    return approval ? { kind: "resolved", approval } : { kind: "not_found" };
  }
  finish(id, status, outcome, remember) {
    const p = this.pending.get(id);
    if (!p) return null;
    this.pending.delete(id);
    clearTimeout(p.timer);
    const approval = { ...p.approval, status };
    if (remember) this.rememberKey(approval.taskId, p.rememberKey);
    this.recent.push(approval);
    if (this.recent.length > APPROVALS_KEPT) this.recent.splice(0, this.recent.length - APPROVALS_KEPT);
    this.deps.bus.publish({ type: "approval.resolved", approval });
    p.settle(outcome);
    this.deps.onChange?.(approval.taskId);
    return approval;
  }
  rememberKey(taskId, key) {
    const set = this.remembered.get(taskId) ?? /* @__PURE__ */ new Set();
    set.add(key);
    this.remembered.set(taskId, set);
  }
  /** Deny everything pending for a task (cancel / shutdown) and forget its remembered keys. */
  endTask(taskId, message = CANCELLED) {
    for (const [id, p] of [...this.pending]) {
      if (p.approval.taskId === taskId) this.finish(id, "denied", { allowed: false, message }, false);
    }
    this.remembered.delete(taskId);
  }
  hasPending(taskId) {
    return [...this.pending.values()].some((p) => p.approval.taskId === taskId);
  }
  list(status) {
    const all = [...[...this.pending.values()].map((p) => p.approval), ...this.recent];
    return (status ? all.filter((a) => a.status === status) : all).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  shutdown() {
    for (const id of [...this.pending.keys()]) this.finish(id, "denied", { allowed: false, message: "Jarvis daemon is shutting down." }, false);
  }
};

// src/artifacts/artifact-service.ts
var ArtifactService = class {
  constructor(store, bus) {
    this.store = store;
    this.bus = bus;
  }
  store;
  bus;
  list(f) {
    return this.store.list().filter((a) => (f.taskId === void 0 || a.taskId === f.taskId) && (f.pinned === void 0 || a.pinned === f.pinned));
  }
  get(id) {
    const artifact = this.store.meta(id);
    if (!artifact) return null;
    return { artifact, content: artifact.kind === "html" ? null : this.store.content(artifact) };
  }
  /** Raw HTML for the sandboxed /view route; null if missing or not html. */
  html(id) {
    const a = this.store.meta(id);
    return a && a.kind === "html" ? String(this.store.content(a)) : null;
  }
  show(input) {
    return this.announce(this.store.upsert(input));
  }
  setPinned(id, pinned) {
    const a = this.store.setPinned(id, pinned);
    return a ? this.announce(a) : null;
  }
  delete(id) {
    const ok = this.store.delete(id);
    if (ok) this.bus.publish({ type: "artifact.deleted", artifactId: id });
    return ok;
  }
  /** Re-publish an artifact written by another process (e.g. `jarvis mcp`). */
  announceById(id) {
    const a = this.store.meta(id);
    return a ? this.announce(a) : null;
  }
  announce(a) {
    this.bus.publish({ type: "artifact.updated", artifact: a });
    return a;
  }
};

// src/artifacts/artifact-store.ts
import { existsSync as existsSync8, readdirSync, readFileSync as readFileSync4, rmSync } from "fs";
import { join as join8 } from "path";

// src/artifacts/kinds.ts
import { z as z10 } from "zod";
var TableSchema = z10.object({
  columns: z10.array(z10.string()).min(1),
  rows: z10.array(z10.array(z10.union([z10.string(), z10.number(), z10.null()])))
});
function hasRemoteUrl(v, depth = 0) {
  const MAX_DEPTH = 50;
  if (depth > MAX_DEPTH || v === null || typeof v !== "object") return false;
  if (Array.isArray(v)) return v.some((x) => hasRemoteUrl(x, depth + 1));
  return Object.entries(v).some(([k, x]) => k === "url" && typeof x === "string" || hasRemoteUrl(x, depth + 1));
}
var text = (ext) => ({
  ext,
  parse: (c) => typeof c === "string" ? { ok: true, value: c } : { ok: false, error: "content must be a string" },
  encode: (v) => String(v),
  decode: (raw) => raw
});
var json = (parse) => ({
  ext: "json",
  parse,
  encode: (v) => JSON.stringify(v),
  decode: (raw) => JSON.parse(raw)
});
function asJson(c) {
  if (typeof c !== "string") return c;
  try {
    return JSON.parse(c);
  } catch {
    return c;
  }
}
var ARTIFACT_KINDS = {
  markdown: text("md"),
  html: text("html"),
  table: json((c) => {
    const r = TableSchema.safeParse(asJson(c));
    return r.success ? { ok: true, value: r.data } : { ok: false, error: "table content must be {columns: string[], rows: (string|number|null)[][]}" };
  }),
  chart: json((c) => {
    const v = asJson(c);
    if (!v || typeof v !== "object" || Array.isArray(v)) return { ok: false, error: "chart content must be a Vega-Lite spec object" };
    if (hasRemoteUrl(v)) return { ok: false, error: "chart specs must inline their data (no `url` fields)" };
    return { ok: true, value: v };
  })
};

// src/artifacts/artifact-store.ts
var ArtifactError = class extends Error {
  name = "ArtifactError";
};
var META_FILE = "meta.json";
var ArtifactStore = class {
  constructor(dir, clock = systemClock, newId2 = newId) {
    this.dir = dir;
    this.clock = clock;
    this.newId = newId2;
  }
  dir;
  clock;
  newId;
  metaPath(id) {
    if (!IdSchema.safeParse(id).success) throw new ArtifactError(`Invalid artifact id: ${id}`);
    return join8(this.dir, id, META_FILE);
  }
  versionPath(a) {
    return join8(this.dir, a.id, `v${a.version}.${ARTIFACT_KINDS[a.kind].ext}`);
  }
  meta(id) {
    const p = this.metaPath(id);
    const parsed = ArtifactSchema.safeParse(readJson(p, null));
    return parsed.success ? parsed.data : null;
  }
  list() {
    if (!existsSync8(this.dir)) return [];
    return readdirSync(this.dir, { withFileTypes: true }).filter((d) => d.isDirectory() && IdSchema.safeParse(d.name).success).map((d) => this.meta(d.name)).filter((a) => a !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  content(a) {
    return ARTIFACT_KINDS[a.kind].decode(readFileSync4(this.versionPath(a), "utf8"));
  }
  upsert(input) {
    const handler = ARTIFACT_KINDS[input.kind];
    const parsed = handler.parse(input.content);
    if (!parsed.ok) throw new ArtifactError(parsed.error);
    const encoded = handler.encode(parsed.value);
    if (Buffer.byteLength(encoded) > ARTIFACT_MAX_BYTES) throw new ArtifactError(`Artifact too large (max ${ARTIFACT_MAX_BYTES} bytes)`);
    const now = isoAt(this.clock.now());
    const prev = input.id ? this.meta(input.id) : null;
    if (input.id && !prev) throw new ArtifactError(`No such artifact: ${input.id}`);
    const artifact = ArtifactSchema.parse({
      id: prev?.id ?? this.newId("art"),
      taskId: input.taskId ?? prev?.taskId ?? null,
      workspaceId: input.workspaceId ?? prev?.workspaceId ?? null,
      title: input.title,
      kind: input.kind,
      version: (prev?.version ?? 0) + 1,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      placement: input.placement ?? "panel",
      pinned: prev?.pinned ?? false
    });
    writeFileAtomic(this.versionPath(artifact), encoded);
    writeJson(this.metaPath(artifact.id), artifact);
    return artifact;
  }
  setPinned(id, pinned) {
    const a = this.meta(id);
    if (!a) return null;
    const next = { ...a, pinned, updatedAt: isoAt(this.clock.now()) };
    writeJson(this.metaPath(id), next);
    return next;
  }
  delete(id) {
    if (!this.meta(id)) return false;
    rmSync(join8(this.dir, id), { recursive: true, force: true });
    return true;
  }
};

// src/audit.ts
import { appendFileSync, chmodSync as chmodSync2, existsSync as existsSync9 } from "fs";
var AuditLog = class {
  constructor(file, clock = systemClock) {
    this.file = file;
    this.clock = clock;
  }
  file;
  clock;
  write(entry) {
    const fresh = !existsSync9(this.file);
    try {
      appendFileSync(this.file, JSON.stringify({ at: nowIso(this.clock), ...entry }) + "\n", { mode: AUDIT_FILE_MODE });
      if (fresh) chmodSync2(this.file, AUDIT_FILE_MODE);
    } catch (err) {
      console.error("[jarvis] audit log write failed:", err.message);
    }
  }
};

// src/brain/brain-store.ts
import { existsSync as existsSync10, readdirSync as readdirSync2, readFileSync as readFileSync5, statSync as statSync3 } from "fs";
import { join as join9, relative as relative3, sep as sep2 } from "path";
import { z as z11 } from "zod";

// src/brain/markdown.ts
var FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
var WIKILINK_RE = /\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g;
var META_KEY_RE = /^[A-Za-z][\w-]*$/;
function parsePage(markdown) {
  const m = FRONTMATTER_RE.exec(markdown);
  if (!m) return { meta: {}, body: markdown };
  const meta = {};
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    if (META_KEY_RE.test(key)) meta[key] = unquote2(line.slice(idx + 1).trim());
  }
  return { meta, body: markdown.slice(m[0].length) };
}
function unquote2(v) {
  return /^".*"$/.test(v) ? JSON.parse(v) : v;
}
function quote(v) {
  return /^[\w ./@+-]*$/.test(v) && v.trim() === v ? v : JSON.stringify(v);
}
function serializePage(meta, body) {
  const lines = Object.entries(meta).filter(([k, v]) => META_KEY_RE.test(k) && v !== "").map(([k, v]) => `${k}: ${quote(v.replace(/\r?\n/g, " "))}`);
  return `---
${lines.join("\n")}
---

${body.trim()}
`;
}
function extractLinks(body) {
  const out = /* @__PURE__ */ new Set();
  for (const m of body.matchAll(WIKILINK_RE)) out.add((m[1] ?? "").trim().toLowerCase());
  return [...out].filter(Boolean);
}
function firstHeading(body) {
  const m = /^#\s+(.+)$/m.exec(body);
  return m?.[1]?.trim() ?? null;
}

// src/brain/search.ts
var TITLE_WEIGHT = 5;
var SLUG_WEIGHT = 3;
var MAX_BODY_HITS_PER_TERM = 10;
var MIN_TERM_LENGTH = 2;
var STOPWORDS = /* @__PURE__ */ new Set(["the", "and", "for", "with", "that", "this", "from", "into", "what", "how", "are", "was", "you", "please", "can", "bir", "ve", "ile"]);
function tokenize(text2) {
  return text2.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((t) => t.length >= MIN_TERM_LENGTH && !STOPWORDS.has(t));
}
function countHits(haystack, term) {
  let n = 0;
  for (let i = haystack.indexOf(term); i >= 0 && n < MAX_BODY_HITS_PER_TERM; i = haystack.indexOf(term, i + term.length)) n++;
  return n;
}
function scorePage(page, terms, requireAll) {
  if (terms.length === 0) return 0;
  const title = page.title.toLowerCase();
  const slug = page.slug.toLowerCase();
  const body = page.body.toLowerCase();
  let score = 0;
  let matched = 0;
  for (const term of terms) {
    const s = countHits(title, term) * TITLE_WEIGHT + countHits(slug, term) * SLUG_WEIGHT + countHits(body, term);
    if (s > 0) matched++;
    score += s;
  }
  if (requireAll && matched < terms.length) return 0;
  return score * (matched / terms.length);
}

// src/brain/brain-store.ts
var PAGE_EXT = ".md";
var FullPageSchema = z11.object({ page: BrainPageSchema, markdown: z11.string(), backlinks: z11.array(z11.string()) });
var BrainStore = class {
  constructor(dir, clock = systemClock) {
    this.dir = dir;
    this.clock = clock;
  }
  dir;
  clock;
  cache = /* @__PURE__ */ new Map();
  fileFor(slug) {
    return join9(this.dir, ...slug.split("/")) + PAGE_EXT;
  }
  walk(dir, out) {
    if (!existsSync10(dir)) return;
    for (const entry of readdirSync2(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const p = join9(dir, entry.name);
      if (entry.isDirectory()) this.walk(p, out);
      else if (entry.name.endsWith(PAGE_EXT)) out.push(p);
    }
  }
  load(file) {
    const slug = relative3(this.dir, file).slice(0, -PAGE_EXT.length).split(sep2).join("/").toLowerCase();
    const mtimeMs = statSync3(file).mtimeMs;
    const hit = this.cache.get(slug);
    if (hit && hit.mtimeMs === mtimeMs) return hit;
    const markdown = readFileSync5(file, "utf8");
    const { meta, body } = parsePage(markdown);
    const page = {
      slug,
      mtimeMs,
      title: meta.title ?? firstHeading(body) ?? slug.split("/").pop() ?? slug,
      type: meta.type,
      updatedAt: meta.updated && !Number.isNaN(Date.parse(meta.updated)) ? new Date(meta.updated).toISOString() : isoAt(mtimeMs),
      body,
      links: extractLinks(body),
      markdown
    };
    this.cache.set(slug, page);
    return page;
  }
  all() {
    const files = [];
    this.walk(this.dir, files);
    return files.map((f) => this.load(f)).filter((p) => p !== null);
  }
  toPublic(p) {
    return { slug: p.slug, title: p.title, type: p.type, updatedAt: p.updatedAt, excerpt: oneLine(p.body.replace(/^#.*$/m, ""), BRAIN_EXCERPT_CHARS) };
  }
  count() {
    return this.all().length;
  }
  exists(slugInput) {
    return existsSync10(this.fileFor(normalizeSlug(slugInput)));
  }
  get(slugInput) {
    const slug = normalizeSlug(slugInput);
    const file = this.fileFor(slug);
    if (!existsSync10(file)) return null;
    const page = this.load(file);
    if (!page) return null;
    return { page: this.toPublic(page), markdown: page.markdown, backlinks: this.backlinks(slug) };
  }
  put(slugInput, input) {
    const slug = normalizeSlug(slugInput);
    ensureDir(this.dir);
    const meta = {
      title: input.title ?? firstHeading(input.body) ?? slug.split("/").pop() ?? slug,
      ...input.type ? { type: input.type } : {},
      ...input.meta ?? {},
      updated: isoAt(this.clock.now())
    };
    writeFileAtomic(this.fileFor(slug), serializePage(meta, input.body));
    const loaded = this.load(this.fileFor(slug));
    if (!loaded) throw new Error(`Failed to write brain page ${slug}`);
    return this.toPublic(loaded);
  }
  backlinks(slugInput) {
    const slug = normalizeSlug(slugInput);
    return this.all().filter((p) => p.slug !== slug && p.links.includes(slug)).map((p) => p.slug).sort();
  }
  /** AND keyword search (all terms must appear), ranked. */
  search(query2, limit = BRAIN_SEARCH_DEFAULT_LIMIT) {
    return this.rank(query2, true, limit).map((p) => this.toPublic(p));
  }
  /** OR-ranked pages for context injection (any term may match). */
  related(text2, limit) {
    return this.rank(text2, false, limit).map((p) => ({ page: this.toPublic(p), body: p.body }));
  }
  rank(text2, requireAll, limit) {
    const terms = [...new Set(tokenize(text2))];
    return this.all().map((p) => ({ p, s: scorePage(p, terms, requireAll) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.p.updatedAt.localeCompare(a.p.updatedAt)).slice(0, limit).map((x) => x.p);
  }
};

// src/brain/context.ts
function brainContext(brain, query2, opts) {
  if (opts.pages === 0 || opts.chars === 0) return "";
  const hits = brain.related(query2, opts.pages);
  if (hits.length === 0) return "";
  const header = "Relevant notes from the Jarvis brain (may be stale; verify before relying on them):";
  const separator = "\n\n";
  let budget = opts.chars - header.length - separator.length;
  const parts = [];
  for (const h of hits) {
    if (budget <= 0) break;
    const chunk = truncate(`### ${h.page.title} ([[${h.page.slug}]])
${h.body.trim()}`, budget);
    parts.push(chunk);
    budget -= chunk.length + separator.length;
  }
  return `${header}${separator}${parts.join(separator)}`;
}

// src/brain/digest.ts
var DIGEST_HEADING_RE = /^##\s+Digest\s*$/im;
var NEXT_H2_RE = /^##\s+/m;
var PROMPT_QUOTE_CHARS = 600;
var DATE_LENGTH = "YYYY-MM-DD".length;
function extractDigestSection(result) {
  if (!result) return null;
  const m = DIGEST_HEADING_RE.exec(result);
  if (!m) return null;
  const rest = result.slice(m.index + m[0].length);
  const next = NEXT_H2_RE.exec(rest);
  const section = (next ? rest.slice(0, next.index) : rest).trim();
  return section || null;
}
var projectSlug = (workspaceId) => `projects/${slugify(workspaceId, 80)}`;
function ensureProjectPage(brain, ws) {
  const slug = projectSlug(ws.id);
  if (!brain.exists(slug)) {
    brain.put(slug, {
      title: ws.name,
      type: "project",
      body: `# ${ws.name}

Workspace: \`${ws.path}\`

Task digests and decisions link here (see backlinks).`,
      meta: { workspace: ws.id }
    });
  }
  return slug;
}
function uniqueSlug(brain, base2) {
  let slug = base2;
  for (let i = 2; brain.exists(slug); i++) slug = `${base2}-${i}`;
  return slug;
}
function digestBody(task, project, filesTouched) {
  const own = extractDigestSection(task.result);
  const outcome = own ?? truncate(task.result ?? task.error ?? "(no result)", BRAIN_DIGEST_RESULT_CHARS);
  const files = filesTouched.length ? filesTouched.map((f) => `- \`${f}\``).join("\n") : "- (none recorded)";
  return [
    `# ${task.title}`,
    "",
    `Project: [[${project}]] | Agent: ${task.agent ?? "unknown"} | Mode: ${task.mode} | Status: ${task.status}`,
    "",
    "## Prompt",
    "",
    `> ${truncate(task.prompt, PROMPT_QUOTE_CHARS).replace(/\n/g, "\n> ")}`,
    "",
    own ? "## Digest" : "## Outcome",
    "",
    outcome,
    "",
    "## Files touched",
    "",
    files
  ].join("\n");
}
function writeTaskDigest(brain, task, ws, filesTouched) {
  const project = ensureProjectPage(brain, ws);
  const slug = uniqueSlug(brain, `tasks/${task.createdAt.slice(0, DATE_LENGTH)}-${slugify(task.title)}`);
  brain.put(slug, {
    title: task.title,
    type: "task-digest",
    body: digestBody(task, project, filesTouched),
    meta: { task: task.id, workspace: ws.id, agent: task.agent ?? "", status: task.status }
  });
  return slug;
}

// src/config/config.ts
import { existsSync as existsSync12, statSync as statSync4 } from "fs";
import { homedir as homedir6 } from "os";
import { basename as basename2, resolve as resolve7 } from "path";

// src/config/paths.ts
import { existsSync as existsSync11 } from "fs";
import { homedir as homedir5 } from "os";
import { join as join10, resolve as resolve6 } from "path";
function resolveJarvisHome(env = process.env) {
  if (env.JARVIS_HOME) return resolve6(env.JARVIS_HOME);
  const dot = join10(homedir5(), ".jarvis");
  if (existsSync11(dot)) return dot;
  if (env.XDG_CONFIG_HOME) return join10(env.XDG_CONFIG_HOME, "jarvis");
  return dot;
}
function pathsFor(home) {
  return {
    home,
    config: join10(home, "config.json"),
    devices: join10(home, "devices.json"),
    gestures: join10(home, "gestures.json"),
    tasksDir: join10(home, "tasks"),
    idempotency: join10(home, "idempotency.json"),
    audit: join10(home, "audit.jsonl"),
    adminSecret: join10(home, "admin.secret"),
    daemonInfo: join10(home, "daemon.json"),
    brainDir: join10(home, "brain"),
    artifactsDir: join10(home, "artifacts")
  };
}

// src/config/config.ts
var ConfigError = class extends Error {
  name = "ConfigError";
};
var MISSING_MTIME = -2;
function uniqueId(base2, taken) {
  let id = base2;
  for (let i = 2; taken(id); i++) id = `${base2}-${i}`;
  return id;
}
var ConfigStore = class {
  paths;
  cached = null;
  mtime = -1;
  constructor(home = resolveJarvisHome()) {
    this.paths = pathsFor(home);
  }
  init() {
    ensureDir(this.paths.home);
    ensureDir(this.paths.tasksDir);
    if (!existsSync12(this.paths.config)) this.save(ConfigSchema.parse({}));
  }
  get() {
    const m = existsSync12(this.paths.config) ? statSync4(this.paths.config).mtimeMs : MISSING_MTIME;
    if (this.cached && m === this.mtime) return this.cached;
    const parsed = ConfigSchema.safeParse(readJson(this.paths.config, {}));
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new ConfigError(`Invalid ${this.paths.config}: ${issues}`);
    }
    this.cached = parsed.data;
    this.mtime = m;
    return parsed.data;
  }
  save(cfg) {
    ensureDir(this.paths.home);
    writeJson(this.paths.config, ConfigSchema.parse(cfg));
    this.cached = null;
  }
  update(fn) {
    const cur = structuredClone(this.get());
    fn(cur);
    this.save(cur);
    return this.get();
  }
  workspace(id) {
    return this.get().workspaces.find((w) => w.id === id);
  }
  addWorkspace(path, name) {
    const abs = resolve7(path);
    if (!existsSync12(abs) || !statSync4(abs).isDirectory()) throw new ConfigError(`Not a directory: ${abs}`);
    if (abs === resolve7(homedir6()) || abs === resolve7("/")) throw new ConfigError("Refusing to add your home directory or / as a workspace; pick a project folder.");
    let added;
    this.update((cfg) => {
      if (cfg.workspaces.some((w) => resolve7(w.path) === abs)) throw new ConfigError(`Already a workspace: ${abs}`);
      const id = uniqueId(slugify(name ?? basename2(abs), 40), (x) => cfg.workspaces.some((w) => w.id === x));
      added = { id, name: name ?? basename2(abs), path: abs };
      cfg.workspaces.push(added);
    });
    return added;
  }
  removeWorkspace(idOrPath) {
    let removed;
    this.update((cfg) => {
      const idx = cfg.workspaces.findIndex((w) => w.id === idOrPath || resolve7(w.path) === resolve7(idOrPath));
      if (idx < 0) throw new ConfigError(`No such workspace: ${idOrPath}`);
      removed = cfg.workspaces.splice(idx, 1)[0];
    });
    return removed;
  }
  action(id) {
    return this.get().actions.find((a) => a.id === id);
  }
  addAction(input) {
    let added;
    this.update((cfg) => {
      const id = input.id ?? uniqueId(slugify(input.name, 40), (x) => cfg.actions.some((a) => a.id === x));
      if (cfg.actions.some((a) => a.id === id)) throw new ConfigError(`Action id already exists: ${id}`);
      const parsed = ActionConfigSchema.safeParse({ ...input, id });
      if (!parsed.success) throw new ConfigError(parsed.error.issues.map((i) => i.message).join("; "));
      if (parsed.data.task && !cfg.workspaces.some((w) => w.id === parsed.data.task?.workspaceId)) {
        throw new ConfigError(`Unknown workspace: ${parsed.data.task.workspaceId}`);
      }
      added = parsed.data;
      cfg.actions.push(added);
    });
    return added;
  }
  removeAction(id) {
    let removed;
    this.update((cfg) => {
      const idx = cfg.actions.findIndex((a) => a.id === id);
      if (idx < 0) throw new ConfigError(`No such action: ${id}`);
      removed = cfg.actions.splice(idx, 1)[0];
    });
    return removed;
  }
};

// src/events/bus.ts
var EventBus = class {
  constructor(startSeq = 0, capacity = EVENT_RING_CAPACITY, clock = systemClock) {
    this.capacity = capacity;
    this.clock = clock;
    this.seq = startSeq;
  }
  capacity;
  clock;
  buf = [];
  seq;
  listeners = /* @__PURE__ */ new Set();
  get lastSeq() {
    return this.seq;
  }
  publish(input) {
    const e = { ...input, seq: ++this.seq, at: nowIso(this.clock) };
    this.buf.push(e);
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity);
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
      }
    }
    return e;
  }
  /** Heartbeats reuse the current seq so Last-Event-ID stays valid; they are never buffered. */
  heartbeat() {
    return { type: "heartbeat", seq: this.seq, at: nowIso(this.clock) };
  }
  /** Buffered events with seq > lastId; `complete` is false if some were already evicted. */
  since(lastId) {
    const events = this.buf.filter((e) => e.seq > lastId);
    const oldest = this.buf[0]?.seq ?? this.seq + 1;
    return { events, complete: lastId >= oldest - 1 };
  }
  get subscriberCount() {
    return this.listeners.size;
  }
  subscribe(l) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }
};

// src/gestures/gesture-store.ts
import { z as z12 } from "zod";
var FileSchema = z12.array(GestureBindingSchema);
var GestureStore = class {
  constructor(file, actionExists) {
    this.file = file;
    this.actionExists = actionExists;
  }
  file;
  actionExists;
  get() {
    const parsed = FileSchema.safeParse(readJson(this.file, []));
    return parsed.success ? parsed.data.filter((b) => this.actionExists(b.actionId)) : [];
  }
  put(bindings) {
    const unknown = bindings.filter((b) => !this.actionExists(b.actionId)).map((b) => b.actionId);
    if (unknown.length) throw new ServiceError(422, ProblemCode.validation, "Unknown action", `No such action(s): ${[...new Set(unknown)].join(", ")}`);
    const gestures = bindings.map((b) => b.gesture);
    if (new Set(gestures).size !== gestures.length) throw new ServiceError(422, ProblemCode.validation, "Duplicate gesture", "Each gesture can be bound to one action only");
    writeJson(this.file, bindings);
    return bindings;
  }
};

// src/http/deps.ts
var StreamRegistry = class {
  byDevice = /* @__PURE__ */ new Map();
  add(deviceId, close) {
    const set = this.byDevice.get(deviceId) ?? /* @__PURE__ */ new Set();
    set.add(close);
    this.byDevice.set(deviceId, set);
    return () => {
      set.delete(close);
    };
  }
  closeDevice(deviceId) {
    for (const close of this.byDevice.get(deviceId) ?? []) close();
    this.byDevice.delete(deviceId);
  }
  closeAll() {
    for (const id of [...this.byDevice.keys()]) this.closeDevice(id);
  }
};

// src/mcp/jarvis-tools.ts
import { z as z13 } from "zod";
var JARVIS_TOOL_NAMES = {
  brainSearch: "brain_search",
  brainGet: "brain_get",
  brainPut: "brain_put",
  brainBacklinks: "brain_backlinks",
  showArtifact: "show_artifact"
};
var json2 = (v) => ({ text: JSON.stringify(v, null, 2) });
function brainTools(brain) {
  const slug = BrainPageSchema.shape.slug;
  return [
    defineTool({
      name: JARVIS_TOOL_NAMES.brainSearch,
      description: "Keyword search the Jarvis brain (shared Markdown memory: projects, decisions, people, task digests). Returns ranked pages with excerpts.",
      shape: { query: z13.string().min(1).max(500), limit: z13.number().int().min(1).max(BRAIN_SEARCH_MAX_LIMIT).optional() },
      handler: ({ query: query2, limit }) => json2(brain.search(query2, limit ?? BRAIN_SEARCH_DEFAULT_LIMIT))
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainGet,
      description: "Read one brain page (full Markdown + backlinks) by slug, e.g. projects/acme.",
      shape: { slug },
      handler: ({ slug: s }) => {
        const page = brain.get(s);
        return page ? json2(page) : { text: `No brain page "${s}"`, isError: true };
      }
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainPut,
      description: "Create or replace a brain page. Body is Markdown; link other pages with [[slug]]. Use for decisions, people, project notes.",
      shape: { slug, title: z13.string().min(1).max(200).optional(), type: z13.string().max(40).optional(), body: z13.string().min(1).max(2e5) },
      handler: ({ slug: s, title, type, body }) => json2(brain.put(s, { title, type, body }))
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainBacklinks,
      description: "List brain pages that link to the given slug.",
      shape: { slug },
      handler: ({ slug: s }) => json2(brain.backlinks(s))
    })
  ];
}
function showArtifactTool(artifacts) {
  return defineTool({
    name: JARVIS_TOOL_NAMES.showArtifact,
    description: "Show a live report on the user's phone/desktop. kind: markdown (string), table ({columns, rows}), chart (Vega-Lite v5 spec with inline data), html (self-contained page; no network). Pass id to update an existing artifact in place (new version). placement 'focus' brings it to the front.",
    shape: {
      title: ArtifactSchema.shape.title,
      kind: ArtifactKindSchema,
      content: z13.union([z13.string(), z13.record(z13.unknown())]),
      placement: ArtifactSchema.shape.placement.removeDefault().optional(),
      id: IdSchema.optional()
    },
    handler: (args, ctx) => {
      const a = artifacts.show({ ...args, taskId: ctx.taskId, workspaceId: ctx.workspaceId });
      return json2({ id: a.id, version: a.version, kind: a.kind, title: a.title });
    }
  });
}
function jarvisTools(deps) {
  return [...brainTools(deps.brain), showArtifactTool(deps.artifacts)];
}

// src/security/devices.ts
import { randomBytes as randomBytes3 } from "crypto";
function generateToken() {
  return randomBytes3(TOKEN_BYTES).toString("base64url");
}
var hashToken = (token) => sha256Hex(token);
var DeviceStore = class {
  constructor(file, deps = {}) {
    this.file = file;
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
    this.reload();
  }
  file;
  devices = [];
  lastPersist = 0;
  dirty = false;
  clock;
  newId;
  reload() {
    this.devices = readJson(this.file, { version: 1, devices: [] }).devices;
  }
  persist() {
    writeJson(this.file, { version: 1, devices: this.devices });
    this.lastPersist = this.clock.now();
    this.dirty = false;
  }
  flush() {
    if (this.dirty) this.persist();
  }
  create(name) {
    const token = generateToken();
    const device = {
      id: this.newId("d"),
      name,
      tokenHash: hashToken(token),
      createdAt: isoAt(this.clock.now()),
      lastSeenAt: null,
      revokedAt: null
    };
    this.devices.push(device);
    this.persist();
    return { device, token };
  }
  /**
   * Resolve a bearer token to an active device. Every stored hash is compared in
   * constant time with no early exit, so timing does not reveal which device matched.
   */
  authenticate(token) {
    if (token.length < TOKEN_MIN_LENGTH || token.length > TOKEN_MAX_LENGTH) return null;
    const h = hashToken(token);
    let match = null;
    for (const d of this.devices) {
      if (digestsEqual(h, d.tokenHash) && !d.revokedAt) match = d;
    }
    if (match) this.touch(match);
    return match;
  }
  touch(d) {
    d.lastSeenAt = isoAt(this.clock.now());
    this.dirty = true;
    if (this.clock.now() - this.lastPersist > LAST_SEEN_PERSIST_INTERVAL_MS) this.persist();
  }
  get(id) {
    return this.devices.find((d) => d.id === id);
  }
  list(includeRevoked = false) {
    return this.devices.filter((d) => includeRevoked || !d.revokedAt);
  }
  /** Returns false if unknown or already revoked. */
  revoke(id) {
    const d = this.devices.find((x) => x.id === id && !x.revokedAt);
    if (!d) return false;
    d.revokedAt = isoAt(this.clock.now());
    this.persist();
    return true;
  }
  toPublic(d, currentId) {
    return { id: d.id, name: d.name, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, current: d.id === currentId };
  }
};

// src/security/pairing.ts
import { randomInt } from "crypto";
function generatePairCode() {
  let s = "";
  for (let i = 0; i < PAIR_CODE_LENGTH; i++) s += PAIR_CODE_ALPHABET[randomInt(PAIR_CODE_ALPHABET.length)];
  return s;
}
function normalizePairCode(input) {
  return input.trim().toUpperCase().replace(/[\s-]/g, "");
}
var PairingManager = class {
  constructor(clock = systemClock, ttlMs = PAIR_CODE_TTL_MS) {
    this.clock = clock;
    this.ttlMs = ttlMs;
  }
  clock;
  ttlMs;
  codes = [];
  create() {
    this.prune();
    while (this.codes.length >= PAIR_CODES_MAX_OUTSTANDING) this.codes.shift();
    const code = generatePairCode();
    const expiresAt = this.clock.now() + this.ttlMs;
    this.codes.push({ code, expiresAt });
    return { code, expiresAt: new Date(expiresAt) };
  }
  /** True exactly once for a valid, unexpired code. */
  consume(input) {
    this.prune();
    const normalized = normalizePairCode(input);
    let hit = -1;
    this.codes.forEach((c, i) => {
      if (safeEqual(c.code, normalized)) hit = i;
    });
    if (hit < 0) return false;
    this.codes.splice(hit, 1);
    return true;
  }
  outstanding() {
    this.prune();
    return this.codes.length;
  }
  prune() {
    const t = this.clock.now();
    this.codes = this.codes.filter((c) => c.expiresAt > t);
  }
};

// src/security/ratelimit.ts
var GC_THRESHOLD_KEYS = 1e3;
var MS_PER_SECOND = 1e3;
var RateLimiter = class {
  constructor(limit, windowMs, clock = systemClock) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.clock = clock;
  }
  limit;
  windowMs;
  clock;
  hits = /* @__PURE__ */ new Map();
  recent(key, t) {
    return (this.hits.get(key) ?? []).filter((x) => x > t - this.windowMs);
  }
  /** Records a hit; returns false when the key is over its limit. */
  hit(key) {
    const t = this.clock.now();
    const arr = this.recent(key, t);
    const allowed = arr.length < this.limit;
    if (allowed) arr.push(t);
    this.hits.set(key, arr);
    this.gc(t);
    return allowed;
  }
  /** True if the key is currently over its limit (does not record a hit). */
  blocked(key) {
    return this.recent(key, this.clock.now()).length >= this.limit;
  }
  retryAfterSeconds(key) {
    const t = this.clock.now();
    const arr = this.recent(key, t);
    if (arr.length === 0) return 0;
    return Math.max(1, Math.ceil((Math.min(...arr) + this.windowMs - t) / MS_PER_SECOND));
  }
  gc(t) {
    if (this.hits.size < GC_THRESHOLD_KEYS) return;
    for (const [k, v] of this.hits) if (v.every((x) => x <= t - this.windowMs)) this.hits.delete(k);
  }
};

// src/tasks/permission-gate.ts
var ALLOW = { behavior: "allow" };
var PermissionGate = class {
  constructor(approvals, settings) {
    this.approvals = approvals;
    this.settings = settings;
  }
  approvals;
  settings;
  /** Low: always auto. Medium: only in build mode with autoApproveMedium. High: never. */
  autoAllowed(c, mode) {
    if (c.risk === "low") return true;
    return c.risk === "medium" && c.autoApprovable && mode === "build" && this.settings().autoApproveMedium;
  }
  forTask(task) {
    const decided = /* @__PURE__ */ new Map();
    return (tool, input, { signal, toolUseId }) => {
      const cached = toolUseId ? decided.get(toolUseId) : void 0;
      if (cached) return cached;
      const p = this.decide(task, tool, input, signal);
      if (toolUseId) decided.set(toolUseId, p);
      return p;
    };
  }
  async decide(task, tool, input, signal) {
    const policy = modePolicy(task.mode, tool, input, task.workspacePath);
    if (policy.action === "deny") return { behavior: "deny", message: policy.reason };
    const c = classify(tool, input, task.workspacePath);
    if (this.autoAllowed(c, task.mode) || this.approvals.isRemembered(task.taskId, c.rememberKey)) return ALLOW;
    const outcome = await this.approvals.request({ taskId: task.taskId, tool, input, classification: c, signal });
    return outcome.allowed ? ALLOW : { behavior: "deny", message: outcome.message };
  }
};

// src/tasks/cursor.ts
function encodeCursor(t) {
  return Buffer.from(`${t.createdAt}|${t.id}`, "utf8").toString("base64url");
}
function decodeCursor(cursor) {
  const raw = Buffer.from(cursor, "base64url").toString("utf8");
  const sep3 = raw.indexOf("|");
  if (sep3 <= 0) return null;
  const createdAt = raw.slice(0, sep3);
  const id = raw.slice(sep3 + 1);
  if (Number.isNaN(Date.parse(createdAt)) || !id) return null;
  return { createdAt, id };
}

// src/tasks/system-prompt.ts
var MODE_RULES = {
  ask: "Mode: ASK. Read-only: answer the question from the code and docs. Do not modify files or run commands that change state.",
  plan: "Mode: PLAN. Use the superskill PM flow to produce or update plan documents under docs/superskill/ only. Do not edit code.",
  build: "Mode: BUILD. Run the full superskill pipeline, including code changes. Risky actions are sent to the user's phone for approval; if one is denied, adapt instead of retrying the same action."
};
function jarvisInstructions(mode, computerName, brainContext2) {
  const t = JARVIS_TOOL_NAMES;
  return [
    `You are being driven remotely by the user's phone through Jarvis on the computer "${computerName}".`,
    "Use the superskill skill (skills/superskill) for any product or engineering work: follow its router, pipeline and work-order flow.",
    MODE_RULES[mode],
    `Memory: the Jarvis brain is shared across agents. Use ${t.brainSearch}/${t.brainGet} before deciding things that may have history, and ${t.brainPut} to record durable decisions.`,
    `Reports: when a table, chart or report would help, call ${t.showArtifact} so it appears live on the user's screen.`,
    "Finish with a short spoken-style summary (2-4 plain sentences, no tables or code) because the phone may read it aloud, then a `## Digest` section listing decisions, files touched and follow-ups.",
    brainContext2
  ].filter(Boolean).join("\n\n");
}

// src/tasks/task-runner.ts
import { relative as relative4, resolve as resolve8 } from "path";
var TaskEventSink = class {
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
  }
  ctx;
  bus;
  outcome = null;
  get taskId() {
    return this.ctx.record.task.id;
  }
  handle(ev) {
    switch (ev.kind) {
      case "session":
        this.ctx.record.sessionId = ev.sessionId;
        return;
      case "text":
        this.bus.publish({ type: "task.text", taskId: this.taskId, text: redactString(ev.text) });
        return;
      case "tool":
        this.trackFile(ev.tool, ev.input);
        this.bus.publish({ type: "task.tool", taskId: this.taskId, toolUseId: ev.toolUseId, tool: ev.tool, summary: summarizeTool(ev.tool, ev.input, this.ctx.workspacePath) });
        return;
      case "tool_result":
        this.bus.publish({ type: "task.tool_result", taskId: this.taskId, toolUseId: ev.toolUseId, ok: ev.ok, summary: oneLine(redactString(ev.summary), TOOL_RESULT_SUMMARY_MAX_CHARS) });
        return;
      case "result":
        this.outcome = { ok: ev.ok, result: ev.text ? redactString(ev.text) : null, error: ev.ok ? null : redactString(ev.error ?? "Failed"), usage: ev.usage ?? null };
        return;
    }
  }
  trackFile(tool, input) {
    const fp = typeof input.file_path === "string" ? input.file_path : null;
    if (!FILE_WRITE_TOOLS.has(tool) || !fp) return;
    const abs = resolve8(this.ctx.workspacePath, fp);
    const shown = isInside(this.ctx.workspacePath, abs) ? relative4(this.ctx.workspacePath, abs) : abs;
    if (!this.ctx.record.filesTouched.includes(shown)) this.ctx.record.filesTouched.push(shown);
  }
  result() {
    return this.outcome ?? { ok: false, result: null, error: "Agent ended without a result.", usage: null };
  }
};
function runInput(ctx) {
  const t = ctx.record.task;
  return {
    taskId: t.id,
    prompt: t.prompt,
    mode: t.mode,
    cwd: ctx.workspacePath,
    resumeSessionId: ctx.resumeSessionId,
    systemAppend: ctx.systemAppend,
    attachments: ctx.attachments,
    tools: { list: ctx.tools, ctx: { taskId: t.id, workspaceId: t.workspaceId } },
    model: ctx.model,
    maxTurns: ctx.maxTurns,
    signal: ctx.signal,
    canUseTool: ctx.canUseTool
  };
}
async function runTask(ctx, bus) {
  const sink = new TaskEventSink(ctx, bus);
  try {
    for await (const ev of ctx.adapter.run(runInput(ctx))) sink.handle(ev);
  } catch (err) {
    return { ok: false, result: null, error: redactString(err.message), usage: null };
  }
  return sink.result();
}

// src/tasks/task-store.ts
import { readdirSync as readdirSync3 } from "fs";
import { join as join11 } from "path";
var ACTIVE_STATUSES = /* @__PURE__ */ new Set(["running", "waiting_approval"]);
var TERMINAL_STATUSES = /* @__PURE__ */ new Set(["succeeded", "failed", "cancelled"]);
var newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
function isOlderThan(t, cursor) {
  return t.createdAt < cursor.createdAt || t.createdAt === cursor.createdAt && t.id < cursor.id;
}
var TaskStore = class {
  constructor(dir) {
    this.dir = dir;
    ensureDir(dir);
  }
  dir;
  records = /* @__PURE__ */ new Map();
  timers = /* @__PURE__ */ new Map();
  loadAll() {
    for (const f of readdirSync3(this.dir)) {
      if (!f.endsWith(".json")) continue;
      const rec = readJson(join11(this.dir, f), null);
      if (rec?.task?.id) this.records.set(rec.task.id, rec);
    }
    return [...this.records.values()];
  }
  maxSeq() {
    let max = 0;
    for (const r of this.records.values()) for (const e of r.events) max = Math.max(max, e.seq);
    return max;
  }
  get(id) {
    return this.records.get(id);
  }
  all() {
    return [...this.records.values()];
  }
  /** Insert or replace, persisted immediately. */
  put(rec) {
    this.records.set(rec.task.id, rec);
    this.flush(rec.task.id);
  }
  appendEvent(id, e) {
    const rec = this.records.get(id);
    if (!rec) return;
    rec.events.push(e);
    if (rec.events.length > TASK_EVENT_LOG_MAX) rec.events.splice(0, rec.events.length - TASK_EVENT_LOG_MAX);
    this.schedule(id);
  }
  schedule(id) {
    if (this.timers.has(id)) return;
    const t = setTimeout(() => this.flush(id), TASK_FLUSH_DEBOUNCE_MS);
    t.unref();
    this.timers.set(id, t);
  }
  flush(id) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
    const rec = this.records.get(id);
    if (rec) writeJson(join11(this.dir, `${id}.json`), rec);
  }
  flushAll() {
    for (const id of [...this.timers.keys()]) this.flush(id);
  }
  query(q) {
    const filtered = this.all().map((r) => r.task).filter((t) => (!q.workspaceId || t.workspaceId === q.workspaceId) && (!q.status || t.status === q.status)).filter((t) => !q.after || isOlderThan(t, q.after)).sort(newestFirst);
    return { items: filtered.slice(0, q.limit), hasMore: filtered.length > q.limit };
  }
};

// src/tasks/task-service.ts
var RESTART_ERROR = "The Jarvis daemon restarted while this task was running. Send a follow-up to continue.";
var STOPPED_ERROR = "The Jarvis daemon was stopped while this task was running. Send a follow-up to continue.";
var ATTACHMENTS_LOST = "The Jarvis daemon restarted before this task started; its attached images were not kept. Please resend.";
var TaskService = class {
  constructor(deps) {
    this.deps = deps;
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
  }
  deps;
  queues = /* @__PURE__ */ new Map();
  running = /* @__PURE__ */ new Map();
  pendingAttachments = /* @__PURE__ */ new Map();
  finishedListeners = [];
  stopping = false;
  clock;
  newId;
  onFinished(l) {
    this.finishedListeners.push(l);
  }
  /** Load persisted tasks, fail interrupted ones, re-queue queued ones, and start logging events per task. */
  start() {
    this.deps.bus.subscribe((e) => this.recordEvent(e));
    const records = this.deps.store.all().sort((a, b) => a.task.createdAt.localeCompare(b.task.createdAt));
    for (const rec of records) {
      if (ACTIVE_STATUSES.has(rec.task.status)) this.setStatus(rec, { status: "failed", error: RESTART_ERROR });
      else if (rec.task.status === "queued" && rec.attachmentCount > 0) this.setStatus(rec, { status: "failed", error: ATTACHMENTS_LOST });
      else if (rec.task.status === "queued") this.enqueue(rec.task);
    }
  }
  taskIdOf(e) {
    switch (e.type) {
      case "task.updated":
        return e.task.id;
      case "task.text":
      case "task.tool":
      case "task.tool_result":
        return e.taskId;
      case "approval.requested":
      case "approval.resolved":
        return e.approval.taskId;
      case "artifact.updated":
        return e.artifact.taskId;
      default:
        return null;
    }
  }
  recordEvent(e) {
    const id = this.taskIdOf(e);
    if (id) this.deps.store.appendEvent(id, e);
  }
  workspace(id) {
    const ws = this.deps.config.workspace(id);
    if (!ws) throw new ServiceError(404, ProblemCode.workspaceNotAllowed, "Unknown workspace", `Workspace "${id}" is not configured on this computer (add it with \`jarvis workspace add\`).`);
    return ws;
  }
  validateFollowUp(req, agentId) {
    if (!req.continueTaskId) return;
    const prev = this.deps.store.get(req.continueTaskId);
    if (!prev) throw notFound(`Task ${req.continueTaskId}`);
    if (prev.task.workspaceId !== req.workspaceId) throw conflict("A follow-up must use the same workspace as the task it continues.");
    if ((prev.task.agent ?? "claude-code") !== agentId) throw conflict("A follow-up must use the same agent as the task it continues.");
    if (!TERMINAL_STATUSES.has(prev.task.status)) throw conflict("The task being continued is still running; wait for it or cancel it first.");
    if (!this.deps.agents.get(prev.task.agent ?? "claude-code").supportsResume) throw conflict("This agent cannot continue previous sessions.");
  }
  create(req, createdBy) {
    this.workspace(req.workspaceId);
    const adapter = this.deps.agents.select(req.agent);
    this.validateFollowUp(req, adapter.id);
    const now = isoAt(this.clock.now());
    const task = {
      id: this.newId("t"),
      workspaceId: req.workspaceId,
      prompt: req.prompt,
      mode: req.mode,
      status: "queued",
      title: titleFromPrompt(req.prompt),
      createdAt: now,
      updatedAt: now,
      createdBy,
      continueTaskId: req.continueTaskId ?? null,
      result: null,
      error: null,
      usage: null,
      agent: adapter.id
    };
    const attachments = req.attachments ?? [];
    this.deps.store.put({ task, sessionId: null, events: [], filesTouched: [], attachmentCount: attachments.length });
    if (attachments.length) this.pendingAttachments.set(task.id, attachments);
    this.deps.bus.publish({ type: "task.updated", task });
    this.enqueue(task);
    return task;
  }
  get(id) {
    const rec = this.deps.store.get(id);
    if (!rec) throw notFound(`Task ${id}`);
    return { task: rec.task, events: rec.events };
  }
  exists(id) {
    return this.deps.store.get(id) !== void 0;
  }
  list(q) {
    const after = q.cursor ? decodeCursor(q.cursor) : void 0;
    if (q.cursor && !after) throw new ServiceError(400, ProblemCode.validation, "Invalid cursor");
    const { items, hasMore } = this.deps.store.query({ workspaceId: q.workspaceId, status: q.status, after: after ?? void 0, limit: q.limit });
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
  }
  cancel(id) {
    const rec = this.deps.store.get(id);
    if (!rec) throw notFound(`Task ${id}`);
    if (rec.task.status === "cancelled") return rec.task;
    if (TERMINAL_STATUSES.has(rec.task.status)) throw conflict(`Task already ${rec.task.status}.`);
    if (rec.task.status === "queued") {
      const q = this.queues.get(rec.task.workspaceId) ?? [];
      this.queues.set(rec.task.workspaceId, q.filter((x) => x !== id));
      this.pendingAttachments.delete(id);
      this.setStatus(rec, { status: "cancelled", error: "Cancelled before it started." });
      return rec.task;
    }
    this.deps.approvals.endTask(id);
    this.running.get(id)?.abort();
    return rec.task;
  }
  /** Approval state changed: flip running <-> waiting_approval. */
  refreshApprovalStatus(taskId) {
    const rec = this.deps.store.get(taskId);
    if (!rec || !ACTIVE_STATUSES.has(rec.task.status)) return;
    const next = this.deps.approvals.hasPending(taskId) ? "waiting_approval" : "running";
    if (next !== rec.task.status) this.setStatus(rec, { status: next });
  }
  setStatus(rec, patch) {
    rec.task = { ...rec.task, ...patch, updatedAt: isoAt(this.clock.now()) };
    this.deps.store.put(rec);
    this.deps.bus.publish({ type: "task.updated", task: rec.task });
  }
  enqueue(task) {
    const q = this.queues.get(task.workspaceId) ?? [];
    q.push(task.id);
    this.queues.set(task.workspaceId, q);
    this.pump(task.workspaceId);
  }
  /** One running task per workspace; the rest wait in FIFO order. */
  pump(workspaceId) {
    const busy = [...this.running.keys()].some((id) => this.deps.store.get(id)?.task.workspaceId === workspaceId);
    if (busy) return;
    const next = this.queues.get(workspaceId)?.shift();
    if (!next) return;
    const rec = this.deps.store.get(next);
    if (!rec || rec.task.status !== "queued") return this.pump(workspaceId);
    void this.execute(rec);
  }
  async execute(rec) {
    const ac = new AbortController();
    this.running.set(rec.task.id, ac);
    this.setStatus(rec, { status: "running" });
    const outcome = await this.runSafely(rec, ac.signal);
    this.running.delete(rec.task.id);
    this.deps.approvals.endTask(rec.task.id);
    this.finish(rec, outcome, ac.signal.aborted);
    this.pump(rec.task.workspaceId);
  }
  async runSafely(rec, signal) {
    try {
      const ws = this.workspace(rec.task.workspaceId);
      const cfg = this.deps.config.get();
      const attachments = this.pendingAttachments.get(rec.task.id) ?? [];
      this.pendingAttachments.delete(rec.task.id);
      const prev = rec.task.continueTaskId ? this.deps.store.get(rec.task.continueTaskId) : void 0;
      return await runTask(
        {
          record: rec,
          adapter: this.deps.agents.get(rec.task.agent ?? cfg.defaultAgent),
          workspacePath: ws.path,
          resumeSessionId: prev?.sessionId ?? null,
          systemAppend: jarvisInstructions(rec.task.mode, cfg.name, this.deps.context(rec.task.prompt, ws)),
          attachments,
          tools: this.deps.tools,
          model: cfg.model,
          maxTurns: cfg.maxTurns,
          signal,
          canUseTool: this.deps.gate.forTask({ taskId: rec.task.id, mode: rec.task.mode, workspacePath: ws.path })
        },
        this.deps.bus
      );
    } catch (err) {
      return { ok: false, result: null, error: err.message, usage: null };
    }
  }
  finish(rec, o, cancelled) {
    if (this.stopping) {
      this.setStatus(rec, { status: "failed", result: o.result, error: STOPPED_ERROR, usage: o.usage });
      return;
    }
    const status = cancelled ? "cancelled" : o.ok ? "succeeded" : "failed";
    this.setStatus(rec, { status, result: o.result, error: cancelled ? "Cancelled." : o.error, usage: o.usage });
    const ws = this.deps.config.workspace(rec.task.workspaceId);
    if (!ws || cancelled) return;
    for (const l of this.finishedListeners) {
      try {
        l(rec.task, rec, ws);
      } catch {
      }
    }
  }
  /** Graceful stop: running tasks end as failed with a clear error; state is flushed. */
  async shutdown() {
    this.stopping = true;
    for (const [id, ac] of this.running) {
      ac.abort();
      const rec = this.deps.store.get(id);
      if (rec && ACTIVE_STATUSES.has(rec.task.status)) this.setStatus(rec, { status: "failed", error: STOPPED_ERROR });
    }
    this.deps.store.flushAll();
  }
};

// src/daemon/container.ts
function defaultAppDir() {
  const dir = fileURLToPath(new URL("../../../jarvis-app/dist", import.meta.url));
  const fromDist = fileURLToPath(new URL("../../jarvis-app/dist", import.meta.url));
  return [dir, fromDist].find((p) => existsSync13(p)) ?? null;
}
function createContainer(o) {
  const clock = o.clock ?? systemClock;
  const config = new ConfigStore(o.home);
  config.init();
  const p = config.paths;
  const store = new TaskStore(p.tasksDir);
  store.loadAll();
  const bus = new EventBus(store.maxSeq(), void 0, clock);
  let tasks = null;
  const approvals = new ApprovalManager({ bus, clock, timeoutMs: () => config.get().approvalTimeoutMs, onChange: (id) => tasks?.refreshApprovalStatus(id) });
  const brain = new BrainStore(p.brainDir, clock);
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir, clock), bus);
  const agents = new AgentRegistry(o.adapters ?? builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  tasks = new TaskService({
    store,
    bus,
    approvals,
    gate: new PermissionGate(approvals, () => config.get()),
    agents,
    config,
    tools: jarvisTools({ brain, artifacts }),
    context: (prompt, ws) => {
      const b = config.get().brain;
      return b.enabled ? brainContext(brain, `${ws.name} ${prompt}`, { pages: b.contextPages, chars: b.contextChars }) : "";
    },
    clock
  });
  const taskService = tasks;
  taskService.onFinished((task, rec, ws) => {
    if (config.get().brain.enabled) writeTaskDigest(brain, task, ws, rec.filesTouched);
  });
  taskService.start();
  const runners = builtinRunners({
    exec: o.exec ?? execFileExecutor,
    platform: o.platform ?? process.platform,
    workspaces: () => config.get().workspaces,
    createTask: (req, by) => taskService.create(req, by)
  });
  const actions = new ActionService(config, runners, bus);
  const devices = new DeviceStore(p.devices, { clock });
  const streams = new StreamRegistry();
  const deps = {
    version: VERSION,
    config,
    devices,
    pairing: new PairingManager(clock),
    pairLimiter: new RateLimiter(PAIR_RATE_LIMIT_PER_WINDOW, RATE_LIMIT_WINDOW_MS, clock),
    authFailureLimiter: new RateLimiter(AUTH_FAILURE_LIMIT_PER_WINDOW, RATE_LIMIT_WINDOW_MS, clock),
    tasks: taskService,
    idempotency: new IdempotencyStore(p.idempotency, clock),
    approvals,
    bus,
    agents,
    brain,
    artifacts,
    actions,
    gestures: new GestureStore(p.gestures, (id) => actions.exists(id)),
    audit: new AuditLog(p.audit, clock),
    adminSecret: o.adminSecret ?? null,
    appDir: config.get().appDir ?? defaultAppDir(),
    heartbeatMs: o.heartbeatMs ?? SSE_HEARTBEAT_MS,
    streams
  };
  return {
    deps,
    config,
    tasks: taskService,
    async shutdown() {
      streams.closeAll();
      approvals.shutdown();
      await taskService.shutdown();
      devices.flush();
    }
  };
}

// src/daemon/server.ts
import { rmSync as rmSync2 } from "fs";
import { serve } from "@hono/node-server";

// src/admin/secret.ts
import { randomBytes as randomBytes4 } from "crypto";
import { existsSync as existsSync14, readFileSync as readFileSync6 } from "fs";
var ADMIN_SECRET_BYTES = 32;
function rotateAdminSecret(file) {
  const secret = randomBytes4(ADMIN_SECRET_BYTES).toString("base64url");
  writeFileAtomic(file, secret + "\n");
  return secret;
}
function readAdminSecret(file) {
  return existsSync14(file) ? readFileSync6(file, "utf8").trim() || null : null;
}

// src/tailscale.ts
import { execFile as execFile2 } from "child_process";
var TAILSCALE_TIMEOUT_MS = 3e3;
function detectTailscaleUrl() {
  const bin = findOnPath("tailscale");
  if (!bin) return Promise.resolve(null);
  return new Promise((resolve9) => {
    execFile2(bin, ["status", "--json"], { timeout: TAILSCALE_TIMEOUT_MS }, (err, stdout) => {
      if (err) return resolve9(null);
      try {
        const s = JSON.parse(stdout);
        const dns = s.Self?.DNSName?.replace(/\.$/, "");
        resolve9(s.BackendState === "Running" && dns ? `https://${dns}` : null);
      } catch {
        resolve9(null);
      }
    });
  });
}

// src/daemon/server.ts
var LAN_HOST = "0.0.0.0";
function listen(fetch, host, port) {
  return new Promise((resolve9, reject) => {
    const server = serve({ fetch, hostname: host, port }, (info) => resolve9({ server, port: info.port }));
    server.once("error", reject);
  });
}
async function startDaemon(o) {
  const log = o.log ?? ((l) => console.log(l));
  const container = createContainer({ ...o, adminSecret: rotateAdminSecret(pathsFor(o.home).adminSecret) });
  const cfg = container.config.get();
  const host = o.lan ? LAN_HOST : LOOPBACK_HOST;
  const port = o.port ?? cfg.port;
  let tailscaleUrl = null;
  void detectTailscaleUrl().then((u) => tailscaleUrl = u);
  const app = createApp(container.deps, {
    port: () => bound,
    publicUrl: () => container.config.get().publicUrl ?? tailscaleUrl ?? `http://${LOOPBACK_HOST}:${bound}`
  });
  const { server, port: bound } = await listen(app.fetch, host, port);
  const info = { pid: process.pid, host, port: bound, startedAt: (/* @__PURE__ */ new Date()).toISOString() };
  writeJson(container.config.paths.daemonInfo, info);
  log(`Jarvis daemon listening on http://${host === LAN_HOST ? "<all interfaces>" : host}:${bound}`);
  return {
    port: bound,
    host,
    url: `http://${LOOPBACK_HOST}:${bound}`,
    async close() {
      await container.shutdown();
      await new Promise((r) => {
        server.close(() => r());
        if ("closeAllConnections" in server) server.closeAllConnections();
      });
      rmSync2(container.config.paths.daemonInfo, { force: true });
    }
  };
}

export {
  LOOPBACK_HOST,
  ADMIN_REQUEST_TIMEOUT_MS,
  readJson,
  fileMode,
  resolveJarvisHome,
  AgentIdSchema,
  TaskModeSchema,
  ActionKindSchema,
  ConfigSchema,
  ConfigStore,
  VERSION,
  BrainStore,
  ADMIN_HEADER,
  adminRoutes,
  PairCodeResponseSchema,
  AdminStatusSchema,
  AdminDeviceListSchema,
  adminPath,
  readAdminSecret,
  DeviceStore,
  toCallToolResult,
  JARVIS_MCP_SERVER,
  findOnPath,
  builtinAdapters,
  AgentRegistry,
  ArtifactService,
  ArtifactStore,
  jarvisTools,
  createApp,
  createContainer,
  startDaemon
};
//# sourceMappingURL=chunk-C55WSRMA.js.map