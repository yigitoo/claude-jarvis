/**
 * Jarvis wire protocol v1 - FROZEN CONTRACT (Gate B).
 * Daemon (apps/jarvis-daemon) and app (apps/jarvis-app) both import from here.
 * Changes: add optional fields only; anything breaking needs /v2 and an ADR.
 *
 * Transport: HTTPS (tailscale serve) or http://127.0.0.1 on the computer itself.
 * Auth: every route except GET /v1/health and POST /v1/pair needs
 *   Authorization: Bearer <deviceToken>
 * Errors: RFC 9457 problem+json (ProblemSchema).
 * Streaming: GET /v1/events -> text/event-stream. Clients use fetch() streaming
 *   (EventSource cannot send headers). Each SSE frame: `id: <seq>\nevent: <type>\ndata: <json>\n\n`.
 *   Reconnect with header Last-Event-ID to replay missed events (daemon keeps a ring buffer).
 */
import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;
export const API_PREFIX = "/v1" as const;

// ---------- primitives ----------
export const IdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
export const IsoDateSchema = z.string().datetime();

export const ProblemSchema = z.object({
  type: z.string().default("about:blank"),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().optional(), // machine-readable, e.g. "unauthorized", "rate_limited", "workspace_not_allowed"
});
export type Problem = z.infer<typeof ProblemSchema>;

// ---------- health ----------
// GET /v1/health (no auth)
// Assistant-agnostic: the daemon drives any coding agent through an adapter.
export const AgentIdSchema = z.enum(["claude-code", "codex", "gemini", "opencode"]);
export type AgentId = z.infer<typeof AgentIdSchema>;
export const AgentInfoSchema = z.object({
  id: AgentIdSchema,
  name: z.string(),
  available: z.boolean(), // binary/SDK found and signed in
  detail: z.string().optional(),
  /** Can relay per-tool approvals (canUseTool-style). Others run in their own sandbox/approval mode. */
  supportsApprovals: z.boolean(),
  supportsResume: z.boolean(),
  isDefault: z.boolean(),
});
export type AgentInfo = z.infer<typeof AgentInfoSchema>;

export const HealthSchema = z.object({
  ok: z.literal(true),
  name: z.string(), // computer name shown in the app
  version: z.string(),
  protocol: z.literal(PROTOCOL_VERSION),
  claude: z.object({ available: z.boolean(), detail: z.string().optional() }), // kept for v1 compat
  agents: z.array(AgentInfoSchema).optional(),
  brain: z.object({ enabled: z.boolean(), pages: z.number().int().nonnegative() }).optional(),
});
export type Health = z.infer<typeof HealthSchema>;

// ---------- pairing ----------
// `jarvis pair` on the computer prints a QR for <baseUrl>/#pair=<code>. Code: 8 chars, single use, expires in 5 min.
// POST /v1/pair (no auth, rate limited: 5/min per IP)
export const PairRequestSchema = z.object({
  code: z.string().min(6).max(32),
  deviceName: z.string().min(1).max(64),
});
export const PairResponseSchema = z.object({
  deviceId: IdSchema,
  token: z.string().min(32), // shown once; daemon stores only a SHA-256 hash
  computerName: z.string(),
});
export type PairRequest = z.infer<typeof PairRequestSchema>;
export type PairResponse = z.infer<typeof PairResponseSchema>;

// GET /v1/devices -> Device[] ; DELETE /v1/devices/:id -> 204 (revoke; a device may revoke itself)
export const DeviceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  createdAt: IsoDateSchema,
  lastSeenAt: IsoDateSchema.nullable(),
  current: z.boolean(),
});
export type Device = z.infer<typeof DeviceSchema>;

// ---------- workspaces (allow-listed project folders, configured on the computer only) ----------
// GET /v1/workspaces -> Workspace[]
export const WorkspaceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  path: z.string(), // display only; the app can never add or change paths
  hasSuperskill: z.boolean(), // docs/superskill exists
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

// ---------- tasks ----------
// mode: ask = read-only answer; plan = superskill PM produces/updates plan docs, no code edits;
//       build = full superskill pipeline incl. edits (approvals still apply).
export const TaskModeSchema = z.enum(["ask", "plan", "build"]);
export const TaskStatusSchema = z.enum([
  "queued", "running", "waiting_approval", "succeeded", "failed", "cancelled",
]);
export type TaskMode = z.infer<typeof TaskModeSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

// POST /v1/tasks  (header Idempotency-Key: <uuid> recommended; same key within 24h returns the same task)
export const CreateTaskRequestSchema = z.object({
  workspaceId: IdSchema,
  prompt: z.string().min(1).max(20_000),
  mode: TaskModeSchema.default("build"),
  /** Continue a previous task's Claude session (follow-up message). */
  continueTaskId: IdSchema.optional(),
  source: z.enum(["text", "voice"]).default("text"),
  /** Which coding agent runs it; omitted = daemon default. Follow-ups must use the same agent. */
  agent: AgentIdSchema.optional(),
});
export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

export const UsageSchema = z.object({
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
  durationMs: z.number().int().nonnegative().optional(),
});

export const TaskSchema = z.object({
  id: IdSchema,
  workspaceId: IdSchema,
  prompt: z.string(),
  mode: TaskModeSchema,
  status: TaskStatusSchema,
  title: z.string(), // short title derived from the prompt
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  createdBy: IdSchema, // deviceId or "local"
  continueTaskId: IdSchema.nullable(),
  result: z.string().nullable(), // final assistant summary (markdown)
  error: z.string().nullable(),
  usage: UsageSchema.nullable(),
  agent: AgentIdSchema.optional(), // optional for v1 compat; daemon always sets it
});
export type Task = z.infer<typeof TaskSchema>;

// GET /v1/tasks?workspaceId=&status=&cursor=&limit= -> TaskPage (newest first, cursor pagination)
export const TaskPageSchema = z.object({
  items: z.array(TaskSchema),
  nextCursor: z.string().nullable(),
});
// GET /v1/tasks/:id -> TaskDetail (task + full event log so far)
// POST /v1/tasks/:id/cancel -> Task
export type TaskPage = z.infer<typeof TaskPageSchema>;

// ---------- approvals (tool permission requests relayed to the phone) ----------
export const RiskSchema = z.enum(["low", "medium", "high"]);
export const ApprovalSchema = z.object({
  id: IdSchema,
  taskId: IdSchema,
  tool: z.string(), // e.g. "Bash", "Write", "Edit", "WebFetch"
  summary: z.string(), // one human line: "Run: npm install zod"
  input: z.record(z.unknown()), // raw tool input, already redacted of secrets
  risk: RiskSchema,
  reason: z.string().optional(), // why the guard flagged it
  createdAt: IsoDateSchema,
  expiresAt: IsoDateSchema, // default 10 min; expiry == deny
  status: z.enum(["pending", "allowed", "denied", "expired"]),
});
export type Approval = z.infer<typeof ApprovalSchema>;

// GET /v1/approvals?status=pending -> Approval[]
// POST /v1/approvals/:id  -> Approval
export const ResolveApprovalRequestSchema = z.object({
  decision: z.enum(["allow", "deny"]),
  /** Allow this exact tool+pattern for the rest of the task. */
  remember: z.boolean().default(false),
  message: z.string().max(2000).optional(), // shown to Claude on deny
});
export type ResolveApprovalRequest = z.infer<typeof ResolveApprovalRequestSchema>;

// ---------- events (SSE) ----------
const base = { seq: z.number().int().nonnegative(), at: IsoDateSchema };
export const JarvisEventSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("task.updated"), task: TaskSchema }),
  z.object({ ...base, type: z.literal("task.text"), taskId: IdSchema, text: z.string() }), // assistant prose, append
  z.object({ ...base, type: z.literal("task.tool"), taskId: IdSchema, toolUseId: z.string(), tool: z.string(), summary: z.string() }),
  z.object({ ...base, type: z.literal("task.tool_result"), taskId: IdSchema, toolUseId: z.string(), ok: z.boolean(), summary: z.string() }),
  z.object({ ...base, type: z.literal("approval.requested"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("approval.resolved"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("heartbeat") }),
]);
export type JarvisEvent = z.infer<typeof JarvisEventSchema>;
export type JarvisEventType = JarvisEvent["type"];

export const TaskDetailSchema = z.object({
  task: TaskSchema,
  events: z.array(JarvisEventSchema),
});
export type TaskDetail = z.infer<typeof TaskDetailSchema>;

// ---------- brain (gbrain-style shared memory over plain Markdown) ----------
// Lives in ~/.jarvis/brain/*.md (frontmatter + [[wikilinks]]), git-friendly, readable by any agent
// via the `jarvis brain` CLI or the `jarvis mcp` stdio MCP server. The daemon writes a short
// task digest page after each finished task (decisions, files, follow-ups) and injects relevant
// pages into new tasks' context.
export const BrainPageSchema = z.object({
  slug: z.string().min(1).max(200), // e.g. "projects/acme/decisions/2026-12-04-auth"
  title: z.string(),
  type: z.string().optional(), // project | decision | person | note | task-digest ...
  updatedAt: IsoDateSchema,
  excerpt: z.string(),
});
export type BrainPage = z.infer<typeof BrainPageSchema>;
// GET /v1/brain/search?q=&limit= -> BrainPage[]   (keyword search, no keys needed)
// GET /v1/brain/pages/:slug -> { page: BrainPage, markdown: string, backlinks: string[] }

// ---------- route table (single source for both sides) ----------
export const routes = {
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
} as const;
