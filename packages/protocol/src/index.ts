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
  /** Who the new device belongs to (hubs with users). Additive. */
  user: z.lazy(() => UserSchema).optional(),
});
export type PairRequest = z.infer<typeof PairRequestSchema>;

// ---------- users (a hub serves a few people; each device belongs to one) ----------
export const UserSchema = z.object({ id: IdSchema, name: z.string(), /** When their profile picture last changed; absent: none. Additive. */ avatarAt: IsoDateSchema.optional() });
export type User = z.infer<typeof UserSchema>;
/** GET /v1/me -> who this device belongs to, and everyone on the hub (for sharing projects). Additive. */
export const MeSchema = z.object({ user: UserSchema, users: z.array(UserSchema) });
export type Me = z.infer<typeof MeSchema>;
/** POST /v1/devices/pair-code -> a one-time code that pairs a new device to the signed-in user. Additive. */
export const DevicePairCodeSchema = z.object({ code: z.string(), url: z.string(), expiresAt: IsoDateSchema });
export type DevicePairCode = z.infer<typeof DevicePairCodeSchema>;
export type PairResponse = z.infer<typeof PairResponseSchema>;

// GET /v1/devices -> Device[] ; DELETE /v1/devices/:id -> 204 (revoke; a device may revoke itself)
export const DeviceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  createdAt: IsoDateSchema,
  lastSeenAt: IsoDateSchema.nullable(),
  current: z.boolean(),
  /** The user the device belongs to. Additive. */
  userId: z.string().optional(),
});
export type Device = z.infer<typeof DeviceSchema>;

// ---------- workspaces (allow-listed project folders, configured on the computer only) ----------
// GET /v1/workspaces -> Workspace[]
export const WorkspaceSchema = z.object({
  id: IdSchema,
  name: z.string(),
  path: z.string(), // display only; the app can never add or change paths
  hasSuperskill: z.boolean(), // docs/superskill exists
  /** Icon picked in the app (a key from the app's icon set); absent = folder. Additive. */
  icon: z.string().max(32).optional(),
  /** Files attached as project context; the agent sees them on every task here. Additive. */
  contextFiles: z.array(z.lazy(() => WorkspaceFileSchema)).optional(),
  /** SSH destination when the project lives on a server (VPS); tasks run there. Additive. */
  host: z.string().optional(),
  /** GitHub "owner/name" when the project was cloned from GitHub in the app. Additive. */
  repo: z.string().optional(),
  /** User ids who may use the project on a shared hub (its creator first shares it). Additive. */
  members: z.array(z.string()).optional(),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

// ---------- tasks ----------
// mode: ask = read-only answer; plan = superskill PM produces/updates plan docs, no code edits;
//       build = full superskill pipeline incl. edits (approvals still apply).
// full = Build without asking: every step runs, except a few critical ones (root, disks, running
// downloaded code, secrets, sending mail). Additive.
export const TaskModeSchema = z.enum(["ask", "plan", "build", "full"]);
export const TaskStatusSchema = z.enum([
  "queued", "running", "waiting_approval", "succeeded", "failed", "cancelled",
]);
export type TaskMode = z.infer<typeof TaskModeSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

// POST /v1/tasks  (header Idempotency-Key: <uuid> recommended; same key within 24h returns the same task)
/** How hard Claude thinks before answering (Claude Code's effort levels). */
export const ClaudeEffortSchema = z.enum(["low", "medium", "high", "xhigh", "max"]);
export type ClaudeEffort = z.infer<typeof ClaudeEffortSchema>;
/** The model Jarvis runs Claude tasks on unless the user picks another in Settings. */
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";
export const DEFAULT_CLAUDE_EFFORT: ClaudeEffort = "medium";
/** A Claude model id or alias ("claude-opus-5-5", "sonnet", "opus[1m]"). */
export const ClaudeModelSchema = z.string().min(1).max(80).regex(/^[A-Za-z0-9._\[\]-]+$/);

export const CreateTaskRequestSchema = z.object({
  workspaceId: IdSchema,
  prompt: z.string().min(1).max(20_000),
  mode: TaskModeSchema.default("build"),
  /** Continue a previous task's Claude session (follow-up message). */
  continueTaskId: IdSchema.optional(),
  source: z.enum(["text", "voice"]).default("text"),
  /** Which coding agent runs it; omitted = daemon default. Follow-ups must use the same agent. */
  agent: AgentIdSchema.optional(),
  /** "Look at this": camera snapshots / screenshots the agent should see (vision). Max 4, each <= 5 MB decoded. */
  attachments: z.array(z.lazy(() => AttachmentSchema)).max(4).optional(),
  /** Files from your Library as context: images are shown to the agent, text is given to it, the rest by path. Additive. */
  libraryFileIds: z.array(IdSchema).max(8).optional(),
  /** Claude model for this run (Settings > Model); omitted = the daemon's default. Additive. */
  model: ClaudeModelSchema.optional(),
  /** Claude reasoning effort for this run; omitted = the daemon's default. Additive. */
  effort: ClaudeEffortSchema.optional(),
});
export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

/** One plan rate-limit window: how much of it is used and when it resets. */
export const PlanWindowSchema = z.object({
  /** Percent of the window used, 0-100. */
  percent: z.number().min(0).max(100),
  /** ISO time the window resets, or null when unknown. */
  resetsAt: z.string().max(64).nullable(),
});
export type PlanWindow = z.infer<typeof PlanWindowSchema>;

/** A subscription's usage after the run (Claude Code on a claude.ai plan); absent for API keys. */
export const PlanUsageSchema = z.object({
  /** "pro", "max", "team", "enterprise". */
  subscription: z.string().max(40).nullable(),
  fiveHour: PlanWindowSchema.optional(),
  sevenDay: PlanWindowSchema.optional(),
  /** Weekly limits of one model family on their own ("Fable", "Opus", "Sonnet"). */
  models: z.array(PlanWindowSchema.extend({ name: z.string().min(1).max(60) })).max(12).optional(),
  /** Paid usage past the plan's limits, when turned on. Amounts in the plan's currency. */
  extraUsage: z
    .object({
      enabled: z.boolean(),
      usedCredits: z.number().nonnegative().nullable(),
      monthlyLimit: z.number().nonnegative().nullable(),
      percent: z.number().min(0).max(100).nullable(),
      currency: z.string().max(8).nullable(),
    })
    .optional(),
});
export type PlanUsage = z.infer<typeof PlanUsageSchema>;

export const UsageSchema = z.object({
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  /** What the run would cost at API prices. On a subscription it is not billed: see plan. */
  costUsd: z.number().nonnegative().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  plan: PlanUsageSchema.optional(),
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
  /** Kept at the top of the history (additive; absent = false). */
  pinned: z.boolean().optional(),
  /** Hidden from the history unless asked for (additive; absent or null = not archived). */
  archivedAt: IsoDateSchema.nullable().optional(),
  /** Deleted: kept in Archived until then, removed for good after (additive; absent or null = not deleted). */
  deleteAt: IsoDateSchema.nullable().optional(),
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
  /** Kept for good: never removed with the conversation it came from (additive). */
  pinned: z.boolean().optional(),
  /** The conversation that wrote it (task digests), if any (additive). */
  taskId: IdSchema.optional(),
});
export type BrainPage = z.infer<typeof BrainPageSchema>;
// GET /v1/brain/search?q=&limit= -> BrainPage[]   (keyword search, no keys needed)
// GET /v1/brain/pages/:slug -> BrainPageDetail
export const BrainPageDetailSchema = z.object({
  page: BrainPageSchema,
  markdown: z.string(),
  backlinks: z.array(z.string()),
});
export type BrainPageDetail = z.infer<typeof BrainPageDetailSchema>;

// ---------- attachments (vision) ----------
export const AttachmentSchema = z.object({
  kind: z.literal("image"),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  dataBase64: z.string().max(7_000_000), // ~5 MB decoded
  caption: z.string().max(500).optional(), // e.g. "camera snapshot"
});
export type Attachment = z.infer<typeof AttachmentSchema>;

// ---------- computer actions (the "open X" layer) ----------
// Actions are DEFINED ONLY ON THE COMPUTER (`jarvis action add ...`, config.json). The phone can list and
// trigger them, never create arbitrary commands. Kinds:
//   open-app  -> macOS `open -a <target>`, Windows `start "" <target>`, Linux `gtk-launch <target>` / exec of an allow-listed binary
//   open-url  -> default browser (http/https only)
//   open-path -> file or folder inside a configured workspace
//   task      -> creates a Task with a stored prompt/mode/workspace (e.g. "morning standup report")
//   media     -> play-pause | next | previous | volume-up | volume-down | mute (OS media keys)
export const ActionKindSchema = z.enum(["open-app", "open-url", "open-path", "task", "media"]);
/** Allowed `target` values for media actions. */
export const MediaCommandSchema = z.enum(["play-pause", "next", "previous", "volume-up", "volume-down", "mute"]);
export type MediaCommand = z.infer<typeof MediaCommandSchema>;
export const ActionSchema = z.object({
  id: IdSchema,
  name: z.string(), // "Spotify", "Open the repo", "Standup report"
  kind: ActionKindSchema,
  target: z.string(), // display only
  /** Spoken phrases that trigger it ("spotify'i ac", "open spotify"); matched case/diacritic-insensitively. */
  phrases: z.array(z.string()).default([]),
  confirm: z.boolean().default(false), // require an extra tap before running
});
export type Action = z.infer<typeof ActionSchema>;
// GET /v1/actions -> Action[]
// POST /v1/actions/:id/run  body: { via: "tap" | "voice" | "gesture" } -> { ok: true, taskId?: string }
export const RunActionRequestSchema = z.object({ via: z.enum(["tap", "voice", "gesture"]) });
export const RunActionResponseSchema = z.object({ ok: z.literal(true), taskId: IdSchema.optional() });

// ---------- gestures (recognized ON DEVICE in the app; frames never leave the device) ----------
// Names follow MediaPipe Gesture Recognizer's canned set.
export const GestureSchema = z.enum([
  "Open_Palm", "Closed_Fist", "Pointing_Up", "Thumb_Up", "Thumb_Down", "Victory", "ILoveYou",
]);
export type Gesture = z.infer<typeof GestureSchema>;
export const GestureBindingSchema = z.object({
  gesture: GestureSchema,
  actionId: IdSchema,
  holdMs: z.number().int().min(200).max(3000).default(600), // must hold the pose this long
});
export type GestureBinding = z.infer<typeof GestureBindingSchema>;
// GET /v1/gestures -> GestureBinding[] ; PUT /v1/gestures body: GestureBinding[] (phone may edit bindings,
// but only to existing action ids - actions themselves stay computer-defined)

/** Built-in app commands a gesture may also be bound to (additive); the app runs them itself. */
export const APP_ACTION_IDS = ["app_stop", "app_new_chat", "app_search", "app_approvals"] as const;
export type AppActionId = (typeof APP_ACTION_IDS)[number];
export const isAppActionId = (id: string): id is AppActionId => (APP_ACTION_IDS as readonly string[]).includes(id);

// ---------- artifacts ("make a report and show it") ----------
// The agent produces live, modular views. It calls the MCP tool `show_artifact` (served by `jarvis mcp`)
// or writes files under <workspace>/.jarvis/artifacts/<id>/ ; the daemon versions them and emits
// artifact.updated so every open app re-renders instantly.
//   markdown -> rendered + sanitized in the app
//   table    -> { columns: string[], rows: (string|number|null)[][] }
//   chart    -> Vega-Lite v5 JSON spec (data inlined); app renders with vega-embed, no remote data URLs
//   html     -> self-contained HTML report, served from GET /v1/artifacts/:id/view with
//               CSP "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
//               and shown in <iframe sandbox="allow-scripts"> (never allow-same-origin): no network, no token access.
export const ArtifactKindSchema = z.enum(["markdown", "table", "chart", "html"]);
export const ArtifactSchema = z.object({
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
  pinned: z.boolean().default(false),
});
export type Artifact = z.infer<typeof ArtifactSchema>;
export const ArtifactContentSchema = z.object({
  artifact: ArtifactSchema,
  /** markdown: string; table: {columns, rows}; chart: Vega-Lite spec; html: null (use the /view URL) */
  content: z.unknown(),
});
export type ArtifactContent = z.infer<typeof ArtifactContentSchema>;
// GET /v1/artifacts?taskId=&pinned= -> Artifact[] (newest first)
// GET /v1/artifacts/:id -> ArtifactContent
// GET /v1/artifacts/:id/view -> text/html (html kind only; sandbox CSP above)
// PATCH /v1/artifacts/:id body PatchArtifactRequest -> Artifact ; DELETE /v1/artifacts/:id -> 204
export const PatchArtifactRequestSchema = ArtifactSchema.pick({ pinned: true }).partial().strict();
export type PatchArtifactRequest = z.infer<typeof PatchArtifactRequestSchema>;

// ---------- events (SSE) ----------
const base = { seq: z.number().int().nonnegative(), at: IsoDateSchema };
export const JarvisEventSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("task.updated"), task: TaskSchema }),
  z.object({ ...base, type: z.literal("task.text"), taskId: IdSchema, text: z.string() }), // assistant prose, append
  // title: what the step is for, in words (Bash's description); detail: the full command or target. Both optional (older daemons, other agents).
  z.object({ ...base, type: z.literal("task.tool"), taskId: IdSchema, toolUseId: z.string(), tool: z.string(), summary: z.string(), title: z.string().optional(), detail: z.string().optional() }),
  // output: the step's output, redacted and clipped, line breaks kept (summary is one line).
  z.object({ ...base, type: z.literal("task.tool_result"), taskId: IdSchema, toolUseId: z.string(), ok: z.boolean(), summary: z.string(), output: z.string().optional() }),
  z.object({ ...base, type: z.literal("approval.requested"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("approval.resolved"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("artifact.updated"), artifact: ArtifactSchema }),
  z.object({ ...base, type: z.literal("artifact.deleted"), artifactId: IdSchema }),
  // A task deleted for good (with its chat's follow-ups, one event each): drop it from every list.
  z.object({ ...base, type: z.literal("task.deleted"), taskId: IdSchema }),
  z.object({ ...base, type: z.literal("action.ran"), actionId: IdSchema, via: z.enum(["tap", "voice", "gesture"]), ok: z.boolean() }),
  // A timer or reminder the agent set (set_timer) is due: say and show the label.
  z.object({ ...base, type: z.literal("timer.fired"), timerId: IdSchema, label: z.string(), taskId: IdSchema.nullable() }),
  // Something in a list changed (another device of yours, or a shared project): refetch it. Additive.
  z.object({ ...base, type: z.literal("changed"), resource: z.enum(["tasks", "todos", "schedules", "artifacts", "brain", "workspaces", "email", "devices", "hub", "databases", "vault"]), id: z.string().nullable() }),
  // Someone shared something with the team: a page saved to team memory, or an item put on the
  // Hub. Sent to everyone but the person who shared it. by = their user id. Additive.
  z.object({ ...base, type: z.literal("shared"), kind: z.enum(["brain", "artifact", "file", "doc"]), id: z.string(), title: z.string(), by: z.string(), byName: z.string().optional() }),
  z.object({ ...base, type: z.literal("heartbeat") }),
]);
export type JarvisEvent = z.infer<typeof JarvisEventSchema>;
export type JarvisEventType = JarvisEvent["type"];

export const TaskDetailSchema = z.object({
  task: TaskSchema,
  events: z.array(JarvisEventSchema),
});
export type TaskDetail = z.infer<typeof TaskDetailSchema>;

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
  listActions: "GET /v1/actions",
  runAction: "POST /v1/actions/:id/run",
  getGestures: "GET /v1/gestures",
  putGestures: "PUT /v1/gestures",
  listArtifacts: "GET /v1/artifacts",
  getArtifact: "GET /v1/artifacts/:id",
  viewArtifact: "GET /v1/artifacts/:id/view",
  patchArtifact: "PATCH /v1/artifacts/:id",
  deleteArtifact: "DELETE /v1/artifacts/:id",
  me: "GET /v1/me",
  createDevicePairCode: "POST /v1/devices/pair-code",
} as const;

// ---------- shared wire constants and shapes (additive; previously documented only in comments) ----------
/** Request header on POST /v1/tasks: the same key within 24h returns the same task. Header names are case-insensitive. */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key" as const;
/** Request header on GET /v1/events: replay buffered events after this seq. */
export const LAST_EVENT_ID_HEADER = "Last-Event-ID" as const;
/** Sandbox CSP for html artifacts (GET /v1/artifacts/:id/view and the app's srcdoc iframe). */
export const ARTIFACT_HTML_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'" as const;
/** URL fragment of the pairing link `jarvis pair` prints: <baseUrl>/#pair=<code>. */
export const PAIR_FRAGMENT_PREFIX = "#pair=" as const;

/** Statuses a task never leaves. Every other status is still active (queued or running). */
export const TERMINAL_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>(["succeeded", "failed", "cancelled"]);
export const isTerminalTaskStatus = (s: TaskStatus): boolean => TERMINAL_TASK_STATUSES.has(s);

/** Content of a `table` artifact: { columns: string[], rows: (string|number|null)[][] }. */
export const TableContentSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
});
export type TableContent = z.infer<typeof TableContentSchema>;
export type TableCell = TableContent["rows"][number][number];

/** GET /v1/gestures response and PUT /v1/gestures body. */
export const GestureBindingsSchema = z.array(GestureBindingSchema);

// ---------- speech (local speech-to-text owned by the daemon; additive) ----------
// The daemon runs whisper.cpp's `whisper-server` (or, opt-in, an installed Hex or NVIDIA Parakeet
// through transcribe.cpp) on this computer.
// Audio goes only to the user's own computer; nothing is sent to a cloud service.
//   GET  /v1/speech/status                 -> SpeechStatus
//   POST /v1/speech/transcriptions?language=&prompt=   body: WAV (audio/wav), <= SPEECH_UPLOAD_MAX_BYTES
//                                           -> TranscriptionResult
//   POST /v1/speech/models/:id/download    -> 202 SpeechDownloadProgress (poll /v1/speech/status)
// A separate table so clients that map every key of `routes` keep compiling.
export const speechRoutes = {
  speechStatus: "GET /v1/speech/status",
  transcribe: "POST /v1/speech/transcriptions",
  downloadSpeechModel: "POST /v1/speech/models/:id/download",
} as const;

/** Max WAV upload for POST /v1/speech/transcriptions (about 13 min of 16 kHz mono 16-bit audio). */
export const SPEECH_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

export const SpeechEngineIdSchema = z.enum(["whisper-server", "hex", "parakeet"]);
/** Catalog model id, e.g. "large-v3-turbo-q5_0" or "silero-v5.1.2". */
export const SpeechModelIdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/);
export type SpeechEngineId = z.infer<typeof SpeechEngineIdSchema>;

/** BCP-47-ish language hint ("en", "tr", "pt-BR") or "auto" for detection. */
export const SpeechLanguageSchema = z.string().min(2).max(16).regex(/^(auto|[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?)$/);

/** Query of POST /v1/speech/transcriptions. The prompt is appended to the daemon's own vocabulary. */
export const TranscriptionQuerySchema = z.object({
  language: SpeechLanguageSchema.optional(),
  prompt: z.string().max(1000).optional(),
});
export type TranscriptionQuery = z.infer<typeof TranscriptionQuerySchema>;

export const TranscriptionResultSchema = z.object({
  text: z.string(),
  /** Detected or requested language; null when the engine does not say. */
  language: z.string().nullable(),
  /** Length of the submitted audio. */
  durationMs: z.number().int().nonnegative(),
  engine: SpeechEngineIdSchema,
});
export type TranscriptionResult = z.infer<typeof TranscriptionResultSchema>;

export const SpeechDownloadStateSchema = z.enum(["idle", "downloading", "verifying", "done", "failed"]);
export const SpeechDownloadProgressSchema = z.object({
  modelId: SpeechModelIdSchema,
  state: SpeechDownloadStateSchema,
  receivedBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  error: z.string().optional(),
});
export type SpeechDownloadProgress = z.infer<typeof SpeechDownloadProgressSchema>;

export const SpeechModelSchema = z.object({
  id: SpeechModelIdSchema,
  name: z.string(),
  /** "whisper" = transcription weights, "vad" = Silero voice activity detector, "parakeet" = NVIDIA Parakeet GGUF for transcribe.cpp. */
  kind: z.enum(["whisper", "vad", "parakeet"]),
  bytes: z.number().int().nonnegative(),
  license: z.string(),
  /** Languages the model is recommended for; multilingual models also accept "auto". */
  languages: z.array(z.string()),
  multilingual: z.boolean(),
  installed: z.boolean(),
  /** sha256 matched the pinned catalog hash. Never true for an entry without a pinned hash. */
  verified: z.boolean(),
  /** The model the daemon uses for transcription (or VAD). */
  selected: z.boolean(),
  download: SpeechDownloadProgressSchema.optional(),
});
export type SpeechModel = z.infer<typeof SpeechModelSchema>;

export const SpeechEngineStatusSchema = z.object({
  id: SpeechEngineIdSchema,
  available: z.boolean(),
  /** stopped | starting | ready | failed (whisper-server child), or the provider's own word. */
  state: z.string(),
  detail: z.string().optional(),
});
export type SpeechEngineStatus = z.infer<typeof SpeechEngineStatusSchema>;

export const SpeechStatusSchema = z.object({
  enabled: z.boolean(),
  /** A transcription request would be served right now (maybe after a warm-up). */
  ready: z.boolean(),
  /** The engine that would serve the next request, or null when none can. */
  engine: SpeechEngineIdSchema.nullable(),
  engines: z.array(SpeechEngineStatusSchema),
  models: z.array(SpeechModelSchema),
  /** speech.provider in config (additive): the dictation model the user picked. */
  provider: z.enum(["whisper", "parakeet", "hex"]).optional(),
  /** What to install or run when not ready, e.g. "brew install whisper-cpp". */
  hint: z.string().optional(),
});
export type SpeechStatus = z.infer<typeof SpeechStatusSchema>;

// ---------- speech out (text-to-speech owned by the daemon; additive) ----------
// Opt-in: speech.tts.provider "kokoro-mlx" runs Kokoro-82M through mlx-audio on Apple Silicon.
// The default provider is "browser": the app speaks with the Web Speech API (speechSynthesis).
// Kokoro has no Turkish voice, so the app falls back to speechSynthesis for any language the
// status does not list (ttsSupportsLanguage below).
//   GET  /v1/speech/tts/status   -> TtsStatus
//   POST /v1/speech/tts          body: TtsRequest (JSON, one sentence or a few, <= TTS_TEXT_MAX_CHARS)
//                                -> audio/wav
// Clients split long answers with splitSpeechSentences and request one sentence at a time, so the
// first audio arrives quickly; they play the WAVs in order from a queue.
export const ttsRoutes = {
  ttsStatus: "GET /v1/speech/tts/status",
  synthesize: "POST /v1/speech/tts",
} as const;

/** Max characters of one POST /v1/speech/tts request. */
export const TTS_TEXT_MAX_CHARS = 1000;
/** Max JSON body of POST /v1/speech/tts (text plus fields, with room for multi-byte characters). */
export const TTS_BODY_MAX_BYTES = 16 * 1024;

export const TtsProviderSchema = z.enum(["off", "kokoro-mlx", "browser"]);
export type TtsProvider = z.infer<typeof TtsProviderSchema>;

/** Kokoro voice id: language/gender prefix, underscore, name ("bm_george", "af_heart"). */
export const TtsVoiceSchema = z.string().min(3).max(32).regex(/^[a-z]{2}_[a-z0-9]+$/);
export const TtsSpeedSchema = z.number().min(0.5).max(2);

export const TtsRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(TTS_TEXT_MAX_CHARS),
    /** Daemon default (speech.tts.voice) when omitted. */
    voice: TtsVoiceSchema.optional(),
    /** 1 = normal; daemon default (speech.tts.speed) when omitted. */
    speed: TtsSpeedSchema.optional(),
    /** Language of the text ("en", "en-GB", "tr"); the voice's language when omitted. */
    lang: SpeechLanguageSchema.optional(),
  })
  .strict();
export type TtsRequest = z.infer<typeof TtsRequestSchema>;

export const TtsStatusSchema = z.object({
  provider: TtsProviderSchema,
  /** POST /v1/speech/tts would be served right now (maybe after a warm-up). */
  ready: z.boolean(),
  /** "kokoro-mlx" when the daemon speaks; null when the app should use speechSynthesis (or stay silent for "off"). */
  engine: z.literal("kokoro-mlx").nullable(),
  /** stopped | starting | ready | failed (the mlx-audio child), or disabled / unavailable. */
  state: z.string(),
  voice: z.string(),
  speed: z.number(),
  /** Languages the daemon can speak (BCP-47, e.g. "en", "en-GB", "pt-BR"); empty when not ready. */
  languages: z.array(z.string()),
  /** Voice ids known to the engine. */
  voices: z.array(z.string()),
  detail: z.string().optional(),
  /** What to install or run when not ready. */
  hint: z.string().optional(),
});
export type TtsStatus = z.infer<typeof TtsStatusSchema>;

/** Whether the daemon should speak text in `lang`; false means: use the browser's speechSynthesis. */
export function ttsSupportsLanguage(status: TtsStatus, lang: string): boolean {
  if (!status.ready || status.engine === null) return false;
  const want = lang.toLowerCase();
  const base = want.split("-")[0]!;
  return status.languages.some((l) => {
    const have = l.toLowerCase();
    return have === want || have === base;
  });
}

const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "prof", "st", "vs", "etc", "e.g", "i.e", "sn", "vb", "bkz"]);
const SENTENCE_END = /[.!?…。！？]+["')\]”’]*(?=\s|$)/g;

/** Splits a chunk longer than `max` at the last comma, semicolon or space before it. */
function splitLong(s: string, max: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(": "));
    const at = cut > max / 3 ? cut + 1 : window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Splits text into sentences for speech, in order, each at most `max` characters. Breaks after
 * . ! ? (and CJK stops) followed by whitespace, and at line breaks; keeps common abbreviations
 * ("Dr.", "e.g.") and decimals ("3.5") whole.
 */
export function splitSpeechSentences(text: string, max = TTS_TEXT_MAX_CHARS): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    let start = 0;
    for (const m of line.matchAll(SENTENCE_END)) {
      const end = m.index + m[0].length;
      const word = /(\S+)$/.exec(line.slice(start, m.index))?.[1]?.toLowerCase() ?? "";
      if (m[0] === "." && (ABBREVIATIONS.has(word) || /^[a-z]$/i.test(word))) continue;
      out.push(line.slice(start, end));
      start = end;
    }
    out.push(line.slice(start));
  }
  return out.map((s) => s.trim()).filter(Boolean).flatMap((s) => splitLong(s, max));
}

/**
 * The part of a task result meant to be read aloud: the text before the first markdown heading
 * (the daemon asks agents for a short spoken summary first, then a "## Digest"), with code
 * blocks dropped and markdown markers, links and URLs reduced to plain words.
 */
export function speakableText(markdown: string): string {
  const head = markdown.split(/^#{1,6}\s/m)[0] ?? "";
  return head
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~>|]+/g, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

// ---------- scheduled tasks (additive) ----------
// A schedule starts the same task on a timer, on this computer, with the same safety checks as a
// task started from the phone (approvals still apply). Times are the daemon's local time.
//   GET    /v1/schedules              -> Schedule[] (soonest next run first)
//   POST   /v1/schedules              body: CreateScheduleRequest -> 201 Schedule
//   PATCH  /v1/schedules/:id          body: PatchScheduleRequest  -> Schedule
//   DELETE /v1/schedules/:id          -> 204
//   POST   /v1/schedules/:id/run      -> 201 Task (run it now; the timer is unchanged)
export const scheduleRoutes = {
  listSchedules: "GET /v1/schedules",
  createSchedule: "POST /v1/schedules",
  patchSchedule: "PATCH /v1/schedules/:id",
  deleteSchedule: "DELETE /v1/schedules/:id",
  runSchedule: "POST /v1/schedules/:id/run",
} as const;

/** hourly: at :MM every hour. daily: every day at HH:MM. weekdays: Monday-Friday. weekly: on `weekday`. */
export const ScheduleRepeatSchema = z.enum(["hourly", "daily", "weekdays", "weekly"]);
export type ScheduleRepeat = z.infer<typeof ScheduleRepeatSchema>;
/** 24-hour local time, "HH:MM". */
export const ScheduleTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const ScheduleSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(120),
  prompt: z.string().min(1).max(20_000),
  workspaceId: IdSchema,
  mode: TaskModeSchema,
  agent: AgentIdSchema.optional(),
  repeat: ScheduleRepeatSchema,
  time: ScheduleTimeSchema,
  /** 0 = Sunday ... 6 = Saturday; used by "weekly". */
  weekday: z.number().int().min(0).max(6).default(1),
  enabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** Next time it will start, or null while paused. */
  nextRunAt: z.string().nullable(),
  lastRunAt: z.string().nullable(),
  lastTaskId: IdSchema.nullable(),
});
export type Schedule = z.infer<typeof ScheduleSchema>;

export const CreateScheduleRequestSchema = ScheduleSchema.pick({ title: true, prompt: true, workspaceId: true, repeat: true, time: true, weekday: true, agent: true })
  .extend({ mode: TaskModeSchema.default("build"), enabled: z.boolean().default(true) })
  .strict();
export type CreateScheduleRequest = z.input<typeof CreateScheduleRequestSchema>;

export const PatchScheduleRequestSchema = CreateScheduleRequestSchema.partial().strict();
export type PatchScheduleRequest = z.input<typeof PatchScheduleRequestSchema>;
export const SchedulesSchema = z.array(ScheduleSchema);

// ---------- managing tasks in the history (additive) ----------
//   PATCH  /v1/tasks/:id   body: PatchTaskRequest -> Task  (rename, pin, archive)
//   DELETE /v1/tasks/:id   -> 204 (only a finished task; 409 while it runs)
// GET /v1/tasks leaves archived tasks out unless ?archived=true (then it lists only those).
//   POST   /v1/tasks/trash body: TrashTasksRequest -> TrashTasksResult  (delete a project's chats at once)
// Deleting softly ("trashed": true, or the bulk route) archives the chat and sets `deleteAt`, TRASH_DAYS
// later; the hub removes it for good then. Until then Archived shows it: restore with archived:false or
// trashed:false, or DELETE it now.
export const taskManageRoutes = {
  patchTask: "PATCH /v1/tasks/:id",
  deleteTask: "DELETE /v1/tasks/:id",
  trashTasks: "POST /v1/tasks/trash",
} as const;
export const TRASH_DAYS = 2;

export const PatchTaskRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    pinned: z.boolean(),
    archived: z.boolean(),
    /** Additive: true deletes softly (see above), false restores. */
    trashed: z.boolean(),
  })
  .partial()
  .strict();
export type PatchTaskRequest = z.infer<typeof PatchTaskRequestSchema>;
/** Every finished chat of yours in that project. Running ones are skipped. */
export const TrashTasksRequestSchema = z.object({ workspaceId: IdSchema }).strict();
export type TrashTasksRequest = z.infer<typeof TrashTasksRequestSchema>;
export const TrashTasksResultSchema = z.object({ trashed: z.number().int(), skipped: z.number().int(), deleteAt: IsoDateSchema });
export type TrashTasksResult = z.infer<typeof TrashTasksResultSchema>;

// ---------- the computer's own name (additive) ----------
//   PATCH /v1/computer   body: RenameComputerRequest -> Health
export const computerRoutes = {
  renameComputer: "PATCH /v1/computer",
} as const;
export const RenameComputerRequestSchema = z.object({ name: z.string().trim().min(1).max(64) }).strict();
export type RenameComputerRequest = z.infer<typeof RenameComputerRequestSchema>;

// ---------- project customisation (additive) ----------
//   PATCH  /v1/workspaces/:id               body: PatchWorkspaceRequest -> Workspace (name, icon; never the path)
//   POST   /v1/workspaces/:id/files         body: AddWorkspaceFileRequest -> 201 Workspace
//   DELETE /v1/workspaces/:id/files/:name   -> Workspace
export const workspaceRoutes = {
  patchWorkspace: "PATCH /v1/workspaces/:id",
  addWorkspaceFile: "POST /v1/workspaces/:id/files",
  deleteWorkspaceFile: "DELETE /v1/workspaces/:id/files/:name",
} as const;

export const WorkspaceFileSchema = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
  addedAt: IsoDateSchema,
});
export type WorkspaceFile = z.infer<typeof WorkspaceFileSchema>;

export const PatchWorkspaceRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    /** null resets to the default folder icon. */
    icon: z.string().max(32).nullable(),
  })
  .partial()
  .strict();
export type PatchWorkspaceRequest = z.infer<typeof PatchWorkspaceRequestSchema>;

/** A context file: plain name (no folders) and base64 bytes, at most 2 MB decoded. */
export const WORKSPACE_FILE_MAX_BYTES = 2 * 1024 * 1024;
export const AddWorkspaceFileRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).regex(/^[^/\\\0]+$/, "a file name, not a path").refine((n) => n !== "." && n !== "..", "a file name"),
    data: z.string().max(Math.ceil((WORKSPACE_FILE_MAX_BYTES * 4) / 3) + 4),
  })
  .strict();
export type AddWorkspaceFileRequest = z.infer<typeof AddWorkspaceFileRequestSchema>;

// ---------- actions defined from the app (additive) ----------
//   POST   /v1/actions       body: CreateActionRequest -> 201 Action
//   DELETE /v1/actions/:id   -> { ok: true }
export const actionManageRoutes = {
  createAction: "POST /v1/actions",
  deleteAction: "DELETE /v1/actions/:id",
} as const;
export const CreateActionRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: ActionKindSchema,
    /** App name, http(s) URL, a path inside a project, or a media command. Ignored for task actions. */
    target: z.string().trim().max(500).default(""),
    phrases: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
    confirm: z.boolean().default(false),
    task: z.object({ workspaceId: IdSchema, prompt: z.string().trim().min(1).max(4000), mode: TaskModeSchema.default("ask") }).strict().optional(),
  })
  .strict();
export type CreateActionRequest = z.input<typeof CreateActionRequestSchema>;

// ---------- memory you can manage (additive) ----------
//   GET    /v1/brain/pinned          -> BrainPage[]  (pages kept for good, newest first)
//   PATCH  /v1/brain/pages/:slug     body: PatchBrainPageRequest -> BrainPage
//   DELETE /v1/brain/pages/:slug     -> { ok: true }
// Deleting a conversation also deletes the digest it wrote, unless that page is pinned.
//   GET    /v1/brain/pages           -> BrainPage[]  (every page but chat notes, newest first: the memory overview)
export const brainManageRoutes = {
  brainPages: "GET /v1/brain/pages",
  brainPinned: "GET /v1/brain/pinned",
  patchBrainPage: "PATCH /v1/brain/pages/:slug",
  deleteBrainPage: "DELETE /v1/brain/pages/:slug",
} as const;
export const PatchBrainPageRequestSchema = z.object({ pinned: z.boolean() }).strict();
export type PatchBrainPageRequest = z.infer<typeof PatchBrainPageRequestSchema>;

// ---------- dictation model choice (additive) ----------
//   PATCH /v1/speech/settings   body: PatchSpeechSettingsRequest -> SpeechStatus
// Parakeet falls back to whisper.cpp for any request it cannot take.
export const speechSettingsRoutes = { patchSpeechSettings: "PATCH /v1/speech/settings" } as const;
export const SpeechProviderSchema = z.enum(["whisper", "parakeet", "hex"]);
export type SpeechProvider = z.infer<typeof SpeechProviderSchema>;
export const PatchSpeechSettingsRequestSchema = z.object({ provider: SpeechProviderSchema }).strict();
export type PatchSpeechSettingsRequest = z.infer<typeof PatchSpeechSettingsRequestSchema>;

// ---------- environments: GitHub repositories and SSH servers (additive) ----------
/** "owner/name" as GitHub spells it. */
export const GithubRepoNameSchema = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/).refine((r) => !r.split("/").some((p) => p.startsWith("-") || p === "." || p === ".."), "Not a repository name");
/** An SSH destination: a Host alias from ~/.ssh/config or user@host. Never starts with "-". */
export const SshHostSchema = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]*(@[A-Za-z0-9][A-Za-z0-9.-]*)?$/, "Use a Host from ~/.ssh/config or user@host").max(200);
/** Absolute ("/srv/app") or home-relative ("~/app") path on the server. */
export const RemotePathSchema = z.string().min(1).max(500).regex(/^(\/|~(\/|$))[^\0\n\r]*$/, "Use an absolute path or one starting with ~/");

export const environmentRoutes = {
  githubRepos: "GET /v1/github/repos",
  cloneGithubRepo: "POST /v1/github/clone",
  sshHosts: "GET /v1/ssh/hosts",
  checkServer: "POST /v1/servers/check",
  addServer: "POST /v1/servers",
  removeWorkspace: "DELETE /v1/workspaces/:id",
  /** A new, empty project (a folder with git) the daemon makes, here or on a server. -> 201 Workspace */
  createProject: "POST /v1/projects/new",
  /** Share a project: replace its member list (user ids; must keep you in it). -> Workspace */
  setWorkspaceMembers: "PUT /v1/workspaces/:id/members",
} as const;

export const SetWorkspaceMembersRequestSchema = z.object({ members: z.array(z.string().min(1).max(64)).min(1).max(50) }).strict();
export type SetWorkspaceMembersRequest = z.infer<typeof SetWorkspaceMembersRequestSchema>;

export const GithubRepoSchema = z.object({
  repo: GithubRepoNameSchema,
  description: z.string().nullable(),
  private: z.boolean(),
  updatedAt: z.string(),
  /** Id of the project already cloned from it, if any. */
  workspaceId: IdSchema.nullable(),
});
export type GithubRepo = z.infer<typeof GithubRepoSchema>;

export const GithubReposResponseSchema = z.object({
  /** missing = the gh CLI is not installed; signed-out = gh is not signed in. */
  status: z.enum(["ready", "missing", "signed-out"]),
  account: z.string().nullable(),
  repos: z.array(GithubRepoSchema),
  /** Whose repositories are listed: the account first, then its organizations. */
  owners: z.array(z.string()).optional(),
});
export type GithubReposResponse = z.infer<typeof GithubReposResponseSchema>;

/** host: clone on that server (into ~/.jarvis/repos there) instead of this computer. */
export const CloneGithubRepoRequestSchema = z.object({ repo: GithubRepoNameSchema, host: SshHostSchema.optional() }).strict();

/** A folder name for a new project: letters, digits, "-", "_" and ".", not starting with a dot or dash. */
export const ProjectFolderNameSchema = z.string().trim().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/, "Use letters, digits, - _ or .");
export const CreateProjectRequestSchema = z.object({ name: ProjectFolderNameSchema, host: SshHostSchema.optional() }).strict();
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const SshHostsResponseSchema = z.object({ hosts: z.array(z.string()) });

export const ServerTargetSchema = z.object({ host: SshHostSchema, path: RemotePathSchema }).strict();
export type ServerTarget = z.infer<typeof ServerTargetSchema>;

export const CheckServerResponseSchema = z.object({
  ok: z.boolean(),
  /** One line: what worked or what failed. */
  detail: z.string(),
  /** Agent CLIs found on the server's PATH. */
  agents: z.array(AgentIdSchema),
  /** The folder as an absolute path on the server ("~/app" resolved), when it was reached. */
  path: z.string().nullable(),
});
export type CheckServerResponse = z.infer<typeof CheckServerResponseSchema>;

export const AddServerRequestSchema = ServerTargetSchema.extend({ name: z.string().trim().min(1).max(120).optional() }).strict();
export type AddServerRequest = z.infer<typeof AddServerRequestSchema>;

// ---------- email: sending accounts, saved templates, scheduled sends (additive) ----------
export const EmailAddressSchema = z.string().trim().max(254).regex(/^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\]]+$/, "Not an email address");

export const emailRoutes = {
  emailStatus: "GET /v1/email",
  configureEmail: "PUT /v1/email",
  removeEmail: "DELETE /v1/email",
  sendEmail: "POST /v1/email/send",
  emailOutbox: "GET /v1/email/outbox",
  cancelEmail: "DELETE /v1/email/outbox/:id",
  /** A failed mail, sent again now. -> OutboxItem */
  retryEmail: "POST /v1/email/outbox/:id/retry",
  emailTemplates: "GET /v1/email/templates",
  createEmailTemplate: "POST /v1/email/templates",
  updateEmailTemplate: "PUT /v1/email/templates/:id",
  deleteEmailTemplate: "DELETE /v1/email/templates/:id",
  removeEmailAccount: "DELETE /v1/email/accounts/:id",
  setDefaultEmailAccount: "PUT /v1/email/accounts/:id/default",
} as const;

/** Where the mail goes out. "custom" is any SMTP server (your domain, your host's mail). */
export const EmailProviderSchema = z.enum(["gmail", "outlook", "icloud", "yandex", "zoho", "custom"]);
export type EmailProvider = z.infer<typeof EmailProviderSchema>;
/** tls = implicit TLS (usually 465); starttls = plain connection upgraded before sign-in (usually 587). */
export const SmtpSecuritySchema = z.enum(["tls", "starttls"]);
export type SmtpSecurity = z.infer<typeof SmtpSecuritySchema>;

export interface EmailProviderPreset {
  label: string;
  host: string;
  port: number;
  security: SmtpSecurity;
  /** "app": the service refuses the normal password over SMTP; it needs an app password. */
  password: "app" | "account";
  /** Where the app password is made, when one is needed. */
  passwordUrl?: string;
}

/** Known providers' submission servers. Custom asks for host, port and security instead. */
export const EMAIL_PROVIDERS: Readonly<Record<Exclude<EmailProvider, "custom">, EmailProviderPreset>> = {
  gmail: { label: "Gmail", host: "smtp.gmail.com", port: 465, security: "tls", password: "app", passwordUrl: "https://myaccount.google.com/apppasswords" },
  outlook: { label: "Outlook", host: "smtp-mail.outlook.com", port: 587, security: "starttls", password: "app", passwordUrl: "https://account.live.com/proofs/AppPassword" },
  icloud: { label: "iCloud Mail", host: "smtp.mail.me.com", port: 587, security: "starttls", password: "app", passwordUrl: "https://account.apple.com/account/manage" },
  yandex: { label: "Yandex", host: "smtp.yandex.com", port: 465, security: "tls", password: "app", passwordUrl: "https://id.yandex.com/security/app-passwords" },
  zoho: { label: "Zoho Mail", host: "smtp.zoho.com", port: 465, security: "tls", password: "account" },
};

/** One sending account. Its password is kept on the computer and never returned. */
export const EmailAccountSchema = z.object({
  id: IdSchema,
  address: z.string(),
  fromName: z.string().nullable(),
  provider: EmailProviderSchema,
  host: z.string(),
  port: z.number().int(),
  security: SmtpSecuritySchema,
  /** Sign-in name when it isn't the address (some hosts use a separate login). */
  username: z.string(),
  /** Mail goes out from this one unless a draft names another. */
  isDefault: z.boolean(),
  /** Whose account it is on a shared hub (absent on accounts from before users: the first user's). */
  userId: z.string().optional(),
});
export type EmailAccount = z.infer<typeof EmailAccountSchema>;

export const EmailStatusSchema = z.object({
  configured: z.boolean(),
  /** The default account (null when none). */
  address: z.string().nullable(),
  fromName: z.string().nullable(),
  accounts: z.array(EmailAccountSchema).default([]),
});
export type EmailStatus = z.infer<typeof EmailStatusSchema>;

/**
 * Adds an account, or updates the one with this address. The password is checked by signing in
 * once and is never returned. `appPassword` is the older name for `password` (Gmail).
 */
export const ConfigureEmailRequestSchema = z
  .object({
    address: EmailAddressSchema,
    password: z.string().min(1).max(256).optional(),
    appPassword: z.string().min(1).max(256).optional(),
    fromName: z.string().trim().max(80).optional(),
    provider: EmailProviderSchema.default("gmail"),
    /** custom only (presets fill these in). */
    host: z.string().trim().min(3).max(253).regex(/^[A-Za-z0-9.-]+$/, "Not a host name").optional(),
    port: z.number().int().min(1).max(65535).optional(),
    security: SmtpSecuritySchema.optional(),
    username: z.string().trim().min(1).max(254).optional(),
  })
  .strict()
  .refine((r) => r.password !== undefined || r.appPassword !== undefined, { message: "A password is required", path: ["password"] })
  .refine((r) => r.provider !== "custom" || (r.host !== undefined && r.port !== undefined), { message: "A custom server needs its host and port", path: ["host"] });
export type ConfigureEmailRequest = z.input<typeof ConfigureEmailRequestSchema>;

export const EmailDraftSchema = z
  .object({
    to: z.array(EmailAddressSchema).min(1).max(20),
    cc: z.array(EmailAddressSchema).max(20).default([]),
    subject: z.string().trim().min(1).max(300),
    body: z.string().min(1).max(50_000),
    /** Send later; absent or past = now. At most a year ahead. */
    sendAt: IsoDateSchema.optional(),
    /** Which account sends it (its address); absent = the default account. */
    from: EmailAddressSchema.optional(),
  })
  .strict();
export type EmailDraft = z.input<typeof EmailDraftSchema>;

export const OutboxItemSchema = z.object({
  id: IdSchema,
  /** The sending account's address (null on mail queued before accounts). */
  from: z.string().nullable().default(null),
  to: z.array(z.string()),
  cc: z.array(z.string()),
  subject: z.string(),
  body: z.string(),
  status: z.enum(["scheduled", "sending", "sent", "failed", "cancelled"]),
  sendAt: IsoDateSchema,
  sentAt: IsoDateSchema.nullable(),
  error: z.string().nullable(),
  createdAt: IsoDateSchema,
  /** app = you pressed Send; agent = a task sent it after your approval. */
  source: z.enum(["app", "agent"]),
  taskId: IdSchema.nullable(),
  /** Who queued it on a shared hub (absent on mail from before users: the first user's). */
  userId: z.string().optional(),
});
export type OutboxItem = z.infer<typeof OutboxItemSchema>;

export const EmailTemplateSchema = z.object({
  id: IdSchema,
  name: z.string(),
  subject: z.string(),
  body: z.string(),
  updatedAt: IsoDateSchema,
  /** Whose template it is on a shared hub (absent on templates from before users: the first user's). */
  userId: z.string().optional(),
});
export type EmailTemplate = z.infer<typeof EmailTemplateSchema>;

export const SaveEmailTemplateRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    subject: z.string().max(300).default(""),
    body: z.string().min(1).max(50_000),
  })
  .strict();
export type SaveEmailTemplateRequest = z.input<typeof SaveEmailTemplateRequestSchema>;

/** "{{name}}" style placeholders in a template, in order of first use. */
export function templateFields(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\{\{\s*([\p{L}\p{N}_ .-]{1,40}?)\s*\}\}/gu)) if (!out.includes(m[1]!)) out.push(m[1]!);
  return out;
}

/** Fills "{{field}}" placeholders; unknown ones stay as written. */
export function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{\{\s*([\p{L}\p{N}_ .-]{1,40}?)\s*\}\}/gu, (all, k: string) => (values[k] !== undefined && values[k] !== "" ? values[k]! : all));
}

// ---------- skills and slash commands of the active agent (additive) ----------
// GET /v1/skills?agent=&workspaceId= : what "/" offers in the composer. Read live from the agent's
// own folders (~/.claude/skills, ~/.codex/skills, ...), so it stays in sync with the agent.
export const skillRoutes = { listSkills: "GET /v1/skills" } as const;

/** skill = a SKILL.md folder; command = a prompt file (Claude/OpenCode .md, Gemini .toml, Codex prompts). */
export const AgentSkillKindSchema = z.enum(["skill", "command"]);
export type AgentSkillKind = z.infer<typeof AgentSkillKindSchema>;
export const AgentSkillSchema = z.object({
  /** What follows the "/": "graphify", "frontend:review" for a nested command. */
  name: z.string().min(1).max(200),
  description: z.string().max(400),
  kind: AgentSkillKindSchema,
  /** user = the home folder (every project); project = this workspace's own. */
  source: z.enum(["user", "project"]),
});
export type AgentSkill = z.infer<typeof AgentSkillSchema>;
export const ListSkillsQuerySchema = z.object({ agent: AgentIdSchema.optional(), workspaceId: z.string().max(200).optional() });
export const AgentSkillsResponseSchema = z.object({ agent: AgentIdSchema, skills: z.array(AgentSkillSchema) });
export type AgentSkillsResponse = z.infer<typeof AgentSkillsResponseSchema>;

// ---------- this computer's load, for the full-screen HUD (additive) ----------
// GET /v1/system/stats -> SystemStats. Read on request from the OS (no history is kept); the HUD
// polls it every few seconds while it is open.
export const systemRoutes = { systemStats: "GET /v1/system/stats", weather: "GET /v1/system/weather" } as const;

// GET /v1/system/weather -> Weather: the current weather where the HUD's owner is (Istanbul by
// default), fetched by the daemon from Open-Meteo and cached for ten minutes.
export const WeatherSchema = z.object({
  place: z.string(),
  /** Air temperature, °C. */
  temperatureC: z.number(),
  /** WMO weather code (0 clear ... 99 thunderstorm with hail). */
  code: z.number().int(),
  /** Short English description of the code ("Partly cloudy"). */
  summary: z.string(),
  isDay: z.boolean(),
  /** When the reading was taken (ISO). */
  at: z.string(),
});
export type Weather = z.infer<typeof WeatherSchema>;

export const SystemStatsSchema = z.object({
  /** When the sample was taken (ISO). */
  at: z.string(),
  cpu: z.object({
    /** Busy share of all cores since the previous sample (or over a short window), 0-100. */
    percent: z.number().min(0).max(100),
    cores: z.number().int().nonnegative(),
    model: z.string().optional(),
  }),
  memory: z.object({
    /** Used the way the OS's own monitor counts it (macOS: app + wired + compressed). */
    usedBytes: z.number().nonnegative(),
    totalBytes: z.number().nonnegative(),
    percent: z.number().min(0).max(100),
  }),
  /** The volume of the home folder; null when it can't be read. */
  disk: z
    .object({ usedBytes: z.number().nonnegative(), totalBytes: z.number().nonnegative(), percent: z.number().min(0).max(100) })
    .nullable(),
  /** null on a computer without a battery, or when it can't be read. */
  battery: z.object({ percent: z.number().min(0).max(100), charging: z.boolean() }).nullable(),
  uptimeSec: z.number().nonnegative(),
});
export type SystemStats = z.infer<typeof SystemStatsSchema>;

// ---------- workspace files: browse, read and edit a project's own files (additive) ----------
// The code screen in the app. Paths are relative to the workspace root, "/"-separated, and never
// leave it (no "..", no symlink out). Local workspaces only; secret files (.env, keys) are never
// served, and files that change what may run (.git hooks, CI workflows, agent settings) are read-only.
export const fileRoutes = {
  /** One folder level: ?path= ("" = the root). */
  listWorkspaceDir: "GET /v1/workspaces/:id/tree",
  /** Every file path under the root for quick open (⌘P), heavy folders skipped. */
  listWorkspacePaths: "GET /v1/workspaces/:id/paths",
  /** A text file: ?path=. */
  readWorkspaceFile: "GET /v1/workspaces/:id/file",
  /** Save (or create) a text file. */
  writeWorkspaceFile: "PUT /v1/workspaces/:id/file",
  /** Any file's bytes for the viewers (PDF, spreadsheets, documents, images): ?path=. */
  readWorkspaceRaw: "GET /v1/workspaces/:id/raw",
} as const;

/** Files up to 25 MB open in the viewers (PDF, XLSX, DOCX, images). */
export const VIEWER_FILE_MAX_BYTES = 25 * 1024 * 1024;

/** Text files up to 1 MB open in the editor; larger or binary files are refused. */
export const EDITOR_FILE_MAX_BYTES = 1024 * 1024;
/** Quick open lists at most this many paths (truncated is set past it). */
export const EDITOR_PATHS_MAX = 20_000;

export const WorkspacePathSchema = z
  .string()
  .max(1024)
  .refine((p) => !p.includes("\0"), "no NUL bytes");

export const WorkspaceDirQuerySchema = z.object({ path: WorkspacePathSchema.default("") });
export const WorkspaceFileQuerySchema = z.object({ path: WorkspacePathSchema.pipe(z.string().min(1)) });

export const WorkspaceEntrySchema = z.object({
  name: z.string(),
  /** Relative to the workspace root, "/"-separated. */
  path: z.string(),
  type: z.enum(["file", "dir"]),
  /** Bytes, files only. */
  size: z.number().int().nonnegative().optional(),
  /** A symbolic link (it is listed only when it stays inside the workspace). */
  link: z.boolean().optional(),
});
export type WorkspaceEntry = z.infer<typeof WorkspaceEntrySchema>;

export const WorkspaceDirSchema = z.object({
  path: z.string(),
  /** Folders first, then files, each alphabetical. */
  entries: z.array(WorkspaceEntrySchema),
});
export type WorkspaceDir = z.infer<typeof WorkspaceDirSchema>;

export const WorkspacePathsSchema = z.object({
  paths: z.array(z.string()),
  truncated: z.boolean(),
});
export type WorkspacePaths = z.infer<typeof WorkspacePathsSchema>;

export const WorkspaceFileContentSchema = z.object({
  path: z.string(),
  content: z.string(),
  size: z.number().int().nonnegative(),
  modifiedAt: IsoDateSchema,
  /** sha256 of the bytes on disk; send it back as baseHash when saving. */
  hash: z.string(),
  /** Set when the file may be read but not saved from the app, with the reason. */
  readOnly: z.string().optional(),
});
export type WorkspaceFileContent = z.infer<typeof WorkspaceFileContentSchema>;

export const WriteWorkspaceFileRequestSchema = z
  .object({
    path: WorkspacePathSchema.pipe(z.string().min(1)),
    content: z.string(),
    /** The hash the edit started from; null creates a new file (refused if one exists). A mismatch is a 409. */
    baseHash: z.string().max(128).nullable(),
  })
  .strict();
export type WriteWorkspaceFileRequest = z.infer<typeof WriteWorkspaceFileRequestSchema>;

// ---------- issues: a project's GitHub issues and Jarvis's own to-do list (additive) ----------
export const issueRoutes = {
  /** The project's to-do list, open first. */
  listTodos: "GET /v1/workspaces/:id/todos",
  createTodo: "POST /v1/workspaces/:id/todos",
  patchTodo: "PATCH /v1/workspaces/:id/todos/:todoId",
  deleteTodo: "DELETE /v1/workspaces/:id/todos/:todoId",
  /** The GitHub repository's issues (gh on the computer): ?state=open|closed. */
  listIssues: "GET /v1/workspaces/:id/issues",
  createIssue: "POST /v1/workspaces/:id/issues",
  /** Close or reopen. */
  patchIssue: "PATCH /v1/workspaces/:id/issues/:number",
} as const;

export const TodoSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(300),
  done: z.boolean(),
  createdAt: IsoDateSchema,
  doneAt: IsoDateSchema.nullable(),
});
export type Todo = z.infer<typeof TodoSchema>;
export const TodoListSchema = z.object({ todos: z.array(TodoSchema) });
export const CreateTodoRequestSchema = z.object({ title: z.string().trim().min(1).max(300) }).strict();
export const PatchTodoRequestSchema = z.object({ title: z.string().trim().min(1).max(300).optional(), done: z.boolean().optional() }).strict();
export type PatchTodoRequest = z.infer<typeof PatchTodoRequestSchema>;

export const IssueStateSchema = z.enum(["open", "closed"]);
export type IssueState = z.infer<typeof IssueStateSchema>;
export const IssueSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  state: IssueStateSchema,
  url: z.string(),
  author: z.string().nullable(),
  labels: z.array(z.object({ name: z.string(), color: z.string() })),
  comments: z.number().int().nonnegative(),
  updatedAt: z.string(),
});
export type Issue = z.infer<typeof IssueSchema>;
export const IssueListSchema = z.object({
  /** no-repo = the project has no GitHub remote; missing / signed-out = gh on the computer. */
  status: z.enum(["ready", "no-repo", "missing", "signed-out"]),
  repo: z.string().nullable(),
  issues: z.array(IssueSchema),
});
export type IssueList = z.infer<typeof IssueListSchema>;
export const IssueQuerySchema = z.object({ state: IssueStateSchema.default("open") });
export const CreateIssueRequestSchema = z.object({ title: z.string().trim().min(1).max(256), body: z.string().max(20_000).default("") }).strict();
export const PatchIssueRequestSchema = z.object({ state: IssueStateSchema }).strict();

// ---------- hub: what the users of a shared Jarvis share with each other (additive) ----------
// Sharing is by choice: you put one of your artifacts, memory pages or a file on the Hub; everyone
// on this Jarvis can open it there; only you can take it off again. A doc is a memory page shown
// live (edits show); a file is a copy uploaded to the hub.
export const hubRoutes = {
  hubItems: "GET /v1/hub",
  shareToHub: "POST /v1/hub",
  hubItem: "GET /v1/hub/:id",
  /** A shared file's bytes (no-store, never sniffed into something that runs). */
  hubItemRaw: "GET /v1/hub/:id/raw",
  unshareHubItem: "DELETE /v1/hub/:id",
  /** What happened on the hub lately, for everyone: shares, projects shared, new chats. */
  hubActivity: "GET /v1/hub/activity",
} as const;

export const HUB_FILE_MAX_BYTES = 10 * 1024 * 1024;

export const HubItemKindSchema = z.enum(["artifact", "doc", "file"]);
export const HubItemSchema = z.object({
  id: IdSchema,
  kind: HubItemKindSchema,
  title: z.string(),
  /** Who shared it (user id) and their name. */
  by: z.string(),
  byName: z.string(),
  createdAt: IsoDateSchema,
  /** artifact: its kind (markdown, table, chart, html); file: its byte size. */
  artifactKind: z.string().optional(),
  size: z.number().int().optional(),
});
export type HubItem = z.infer<typeof HubItemSchema>;

export const HubItemDetailSchema = z.object({
  item: HubItemSchema,
  /** doc: the page's Markdown as it is now. */
  markdown: z.string().optional(),
  /** artifact: the artifact and its content, as GET /v1/artifacts/:id gives it. */
  artifact: ArtifactContentSchema.optional(),
});
export type HubItemDetail = z.infer<typeof HubItemDetailSchema>;

export const ShareToHubRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("artifact"), id: IdSchema }).strict(),
  z.object({ kind: z.literal("doc"), slug: z.string().min(1).max(200) }).strict(),
  z.object({ kind: z.literal("file"), name: z.string().trim().min(1).max(200), data: z.string().max(Math.ceil((HUB_FILE_MAX_BYTES * 4) / 3) + 4) }).strict(),
  /** A copy of one of your Library files (no upload: the hub already has it). Additive. */
  z.object({ kind: z.literal("library"), id: IdSchema }).strict(),
]);
export type ShareToHubRequest = z.infer<typeof ShareToHubRequestSchema>;

export const HubActivitySchema = z.object({
  at: IsoDateSchema,
  /** Who did it (user id) and their name. */
  by: z.string(),
  byName: z.string(),
  /** One plain line, e.g. "shared a file: plan.pdf". Never a chat's text or a private page. */
  text: z.string(),
});
export type HubActivity = z.infer<typeof HubActivitySchema>;

// ---------- library: each user's files, kept on the hub (additive) ----------
// Everything you upload, and the images you attach in chats, in one place that is the same on all
// your devices. Per user: another user's file or folder answers 404. Changes send
// `changed { resource: "artifacts", id: "library" }` (an existing resource, so old apps accept it).
//   GET    /v1/library                 -> LibraryListing
//   POST   /v1/library   body: UploadLibraryFileRequest -> LibraryFile (201)
//   GET    /v1/library/:id             -> LibraryFile
//   GET    /v1/library/:id/raw         -> the bytes (no-store, sandboxed, never sniffed)
//   GET    /v1/library/:id/thumb       -> a small picture of an image (404 when there is none)
//   PATCH  /v1/library/:id   body: PatchLibraryFileRequest -> LibraryFile (rename, move, favorite)
//   DELETE /v1/library/:id             -> 204
//   POST   /v1/library/folders   body: { name } -> LibraryFolder (201)
//   PATCH  /v1/library/folders/:id  body: { name } -> LibraryFolder
//   DELETE /v1/library/folders/:id     -> 204 (its files move to the top level)
// A chat uses files from it with CreateTaskRequest.libraryFileIds.
export const libraryRoutes = {
  libraryList: "GET /v1/library",
  uploadLibraryFile: "POST /v1/library",
  createLibraryFolder: "POST /v1/library/folders",
  patchLibraryFolder: "PATCH /v1/library/folders/:id",
  deleteLibraryFolder: "DELETE /v1/library/folders/:id",
  libraryFile: "GET /v1/library/:id",
  libraryFileRaw: "GET /v1/library/:id/raw",
  libraryFileThumb: "GET /v1/library/:id/thumb",
  patchLibraryFile: "PATCH /v1/library/:id",
  deleteLibraryFile: "DELETE /v1/library/:id",
} as const;

export const LIBRARY_FILE_MAX_BYTES = 25 * 1024 * 1024;
export const LIBRARY_USER_MAX_BYTES = 5 * 1024 * 1024 * 1024;
export const LIBRARY_THUMB_MAX_BYTES = 256 * 1024;
/** How many library files one message can carry as context. */
export const LIBRARY_CONTEXT_MAX_FILES = 8;
/** The `changed` id that means "your library changed" (resource "artifacts"). */
export const LIBRARY_CHANGED_ID = "library";

export const LibraryFileSchema = z.object({
  id: IdSchema,
  name: z.string(),
  /** As uploaded or guessed from the name; application/octet-stream when unknown. */
  mediaType: z.string(),
  size: z.number().int(),
  folderId: IdSchema.nullable(),
  favorite: z.boolean(),
  /** upload: put here by you; chat: an image attached in a chat (taskId says which). */
  source: z.enum(["upload", "chat"]),
  taskId: IdSchema.nullable(),
  hasThumb: z.boolean(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  /** Last opened or used in a chat. */
  usedAt: IsoDateSchema.nullable(),
});
export type LibraryFile = z.infer<typeof LibraryFileSchema>;

export const LibraryFolderSchema = z.object({ id: IdSchema, name: z.string(), createdAt: IsoDateSchema });
export type LibraryFolder = z.infer<typeof LibraryFolderSchema>;

export const LibraryListingSchema = z.object({
  files: z.array(LibraryFileSchema),
  folders: z.array(LibraryFolderSchema),
  usedBytes: z.number().int(),
  maxBytes: z.number().int(),
});
export type LibraryListing = z.infer<typeof LibraryListingSchema>;

const LibraryName = z.string().trim().min(1).max(200);
export const UploadLibraryFileRequestSchema = z
  .object({
    name: LibraryName,
    data: z.string().max(Math.ceil((LIBRARY_FILE_MAX_BYTES * 4) / 3) + 4),
    mediaType: z.string().max(200).optional(),
    folderId: IdSchema.optional(),
    /** A small JPEG/PNG/WebP of an image, made by the app. */
    thumbnail: z.string().max(Math.ceil((LIBRARY_THUMB_MAX_BYTES * 4) / 3) + 4).optional(),
  })
  .strict();
export type UploadLibraryFileRequest = z.infer<typeof UploadLibraryFileRequestSchema>;

export const PatchLibraryFileRequestSchema = z
  .object({ name: LibraryName.optional(), folderId: IdSchema.nullable().optional(), favorite: z.boolean().optional(), used: z.literal(true).optional() })
  .strict();
export type PatchLibraryFileRequest = z.infer<typeof PatchLibraryFileRequestSchema>;

export const LibraryFolderRequestSchema = z.object({ name: z.string().trim().min(1).max(80) }).strict();
export type LibraryFolderRequest = z.infer<typeof LibraryFolderRequestSchema>;

// ---------- Daemon log ----------
// GET /v1/system/logs?limit= -> DaemonLogLine[]  (the daemon's recent console lines, oldest first,
// kept in memory since it started; for Settings > Logs). Additive.
export const logRoutes = { daemonLogs: "GET /v1/system/logs" } as const;
export const DaemonLogLineSchema = z.object({ at: IsoDateSchema, level: z.enum(["info", "warn", "error"]), text: z.string() });
export type DaemonLogLine = z.infer<typeof DaemonLogLineSchema>;

// ---------- Profile pictures ----------
// PUT    /v1/me/avatar   body: PutAvatarRequest -> Me   (your picture: PNG, JPEG or WebP, <= 256 KB)
// DELETE /v1/me/avatar   -> Me
// GET    /v1/users/:id/avatar -> the picture's bytes (any paired device; 404 when none)
// A user with a picture has `avatarAt` (when it last changed) in Me's user and users. Additive.
export const AVATAR_MAX_BYTES = 256 * 1024;
export const avatarRoutes = { putAvatar: "PUT /v1/me/avatar", deleteAvatar: "DELETE /v1/me/avatar", userAvatar: "GET /v1/users/:id/avatar" } as const;
export const PutAvatarRequestSchema = z.object({ data: z.string().min(1).max(Math.ceil((AVATAR_MAX_BYTES * 4) / 3) + 4) }).strict();
export type PutAvatarRequest = z.infer<typeof PutAvatarRequestSchema>;

// ---------- Preferences ----------
// GET /v1/me/prefs -> UserPrefs   (your app preferences, the same on every device you pair)
// PUT /v1/me/prefs body: PutUserPrefsRequest -> UserPrefs   (replaces them; <= 16 KB of JSON)
// The keys are the app's business; the hub keeps them as given. A change sends `changed`
// "devices" to your other devices, which refetch. Additive.
export const PREFS_MAX_BYTES = 16 * 1024;
export const prefsRoutes = { getPrefs: "GET /v1/me/prefs", putPrefs: "PUT /v1/me/prefs" } as const;
export const UserPrefsSchema = z.object({ prefs: z.record(z.string(), z.unknown()), updatedAt: IsoDateSchema.nullable() });
export type UserPrefs = z.infer<typeof UserPrefsSchema>;
export const PutUserPrefsRequestSchema = z.object({ prefs: z.record(z.string(), z.unknown()) }).strict();
export type PutUserPrefsRequest = z.infer<typeof PutUserPrefsRequestSchema>;

// ---------- Databases: a client for MongoDB, MySQL, PostgreSQL and SQLite (additive) ----------
// Connections are per user (another user's id answers 404). Passwords and connection strings live
// in the vault, encrypted at rest, and never come back in plain text once saved.
//   GET    /v1/databases                      -> DbConnection[]
//   POST   /v1/databases       body: SaveDbConnectionRequest -> DbConnection (201)
//   POST   /v1/databases/test  body: SaveDbConnectionRequest -> DbTestResult (try before saving)
//   PATCH  /v1/databases/:id   body: PatchDbConnectionRequest -> DbConnection
//   DELETE /v1/databases/:id   -> 204 (its own vault secret goes with it)
//   POST   /v1/databases/:id/test              -> DbTestResult
//   GET    /v1/databases/:id/databases          -> DbDatabaseList
//   GET    /v1/databases/:id/objects?database=  -> DbObjectTree (schemas > tables, views, collections)
//   GET    /v1/databases/:id/columns?database=&schema=&object= -> DbColumn[]
//   GET    /v1/databases/:id/rows?database=&schema=&object=&offset=&limit=&sort=&dir= -> DbResult
//   POST   /v1/databases/:id/query  body: DbQueryRequest -> DbQueryResponse
//   GET    /v1/databases/:id/history -> DbHistoryEntry[] ; DELETE -> 204
// Queries are read-only unless the connection allows writes AND the request sets allowWrites; a
// write then answers { kind: "confirm" } with its risk once, and runs when sent again with the
// token (the person's own yes, like an approval). Timeouts and row limits always apply.
export const databaseRoutes = {
  listDbConnections: "GET /v1/databases",
  createDbConnection: "POST /v1/databases",
  testDbDraft: "POST /v1/databases/test",
  /** Connections written in your projects' .env, docker-compose and Prisma files, and SQLite files there. */
  discoverDbConnections: "GET /v1/databases/discovered",
  importDbConnections: "POST /v1/databases/import",
  patchDbConnection: "PATCH /v1/databases/:id",
  deleteDbConnection: "DELETE /v1/databases/:id",
  testDbConnection: "POST /v1/databases/:id/test",
  dbDatabases: "GET /v1/databases/:id/databases",
  dbObjects: "GET /v1/databases/:id/objects",
  dbColumns: "GET /v1/databases/:id/columns",
  dbRows: "GET /v1/databases/:id/rows",
  dbQuery: "POST /v1/databases/:id/query",
  dbHistory: "GET /v1/databases/:id/history",
  clearDbHistory: "DELETE /v1/databases/:id/history",
} as const;

export const DB_ROW_LIMIT_DEFAULT = 200;
export const DB_ROW_LIMIT_MAX = 5000;
export const DB_TIMEOUT_DEFAULT_MS = 15_000;
export const DB_TIMEOUT_MAX_MS = 120_000;
export const DB_QUERY_MAX_CHARS = 100_000;

export const DbEngineSchema = z.enum(["postgres", "mysql", "mongodb", "sqlite"]);
export type DbEngine = z.infer<typeof DbEngineSchema>;
/** off: plain; require: encrypted, any certificate; verify: encrypted, certificate checked. */
export const DbSslModeSchema = z.enum(["off", "require", "verify"]);
export type DbSslMode = z.infer<typeof DbSslModeSchema>;

export const DbConnectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  engine: DbEngineSchema,
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  user: z.string().nullable(),
  /** The default database (postgres, mysql, mongodb). */
  database: z.string().nullable(),
  /** sqlite: the file's absolute path on the hub. */
  file: z.string().nullable(),
  ssl: DbSslModeSchema,
  /** Saved as a connection string: shown with its password masked. */
  urlRedacted: z.string().nullable(),
  /** The vault secret holding the password or connection string. */
  secretId: IdSchema.nullable(),
  /** Off: nothing but reads ever run on this connection. */
  allowWrites: z.boolean(),
  color: z.string().nullable(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
});
export type DbConnection = z.infer<typeof DbConnectionSchema>;

const DbText = z.string().trim().max(500);
export const SaveDbConnectionRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    engine: DbEngineSchema,
    host: DbText.optional(),
    port: z.number().int().min(1).max(65535).optional(),
    user: DbText.optional(),
    database: DbText.optional(),
    file: z.string().trim().max(1000).optional(),
    ssl: DbSslModeSchema.optional(),
    /** A full connection string (postgres://, mysql://, mongodb[+srv]://). Goes into the vault. */
    url: z.string().trim().max(4000).optional(),
    /** Goes into the vault; never stored with the connection. */
    password: z.string().max(1000).optional(),
    /** Use a secret already in the vault instead of password/url. */
    secretId: IdSchema.optional(),
    allowWrites: z.boolean().optional(),
    color: z.string().max(20).optional(),
  })
  .strict();
export type SaveDbConnectionRequest = z.infer<typeof SaveDbConnectionRequestSchema>;
/** Fields left out stay as they are; password/url replace the stored secret; null clears. */
export const PatchDbConnectionRequestSchema = SaveDbConnectionRequestSchema.partial()
  .extend({ secretId: IdSchema.nullable().optional(), clearSecret: z.boolean().optional() })
  .strict();
export type PatchDbConnectionRequest = z.infer<typeof PatchDbConnectionRequestSchema>;
/** A connection found in a project's files. The secret stays on the hub: importing reads it again there. */
export const DiscoveredDbConnectionSchema = z.object({
  /** Stable for the same project, file and entry. */
  id: z.string(),
  name: z.string(),
  engine: DbEngineSchema,
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  user: z.string().nullable(),
  database: z.string().nullable(),
  file: z.string().nullable(),
  urlRedacted: z.string().nullable(),
  /** A password (or a connection string holding one) goes into the vault on import. */
  hasPassword: z.boolean(),
  project: z.object({ id: IdSchema, name: z.string() }),
  /** Where it was found, relative to the project: ".env.local · DATABASE_URL". */
  source: z.string(),
  /** A saved connection already points at the same place. */
  added: z.boolean(),
});
export type DiscoveredDbConnection = z.infer<typeof DiscoveredDbConnectionSchema>;
export const ImportDbConnectionsRequestSchema = z.object({ ids: z.array(z.string().max(100)).min(1).max(50) }).strict();
export type ImportDbConnectionsRequest = z.infer<typeof ImportDbConnectionsRequestSchema>;
export const ImportDbConnectionsResponseSchema = z.object({ imported: z.array(DbConnectionSchema), failed: z.array(z.object({ id: z.string(), error: z.string() })) });
export type ImportDbConnectionsResponse = z.infer<typeof ImportDbConnectionsResponseSchema>;

export const DbTestResultSchema = z.object({ ok: z.boolean(), serverVersion: z.string().nullable(), latencyMs: z.number().int(), error: z.string().optional() });
export type DbTestResult = z.infer<typeof DbTestResultSchema>;

export const DbDatabaseListSchema = z.object({ databases: z.array(z.string()), current: z.string().nullable() });
export type DbDatabaseList = z.infer<typeof DbDatabaseListSchema>;

export const DbObjectKindSchema = z.enum(["table", "view", "collection"]);
export const DbObjectSchema = z.object({ name: z.string(), kind: DbObjectKindSchema });
export type DbObject = z.infer<typeof DbObjectSchema>;
export const DbObjectTreeSchema = z.object({
  database: z.string().nullable(),
  /** Postgres schemas; one entry (named after the database) for the others. */
  schemas: z.array(z.object({ name: z.string(), objects: z.array(DbObjectSchema) })),
});
export type DbObjectTree = z.infer<typeof DbObjectTreeSchema>;

export const DbColumnSchema = z.object({ name: z.string(), type: z.string().nullable(), nullable: z.boolean().nullable(), primaryKey: z.boolean() });
export type DbColumn = z.infer<typeof DbColumnSchema>;

export const DbObjectQuerySchema = z.object({ database: z.string().max(200).optional(), schema: z.string().max(200).optional(), object: z.string().min(1).max(200) });
export const DbRowsQuerySchema = DbObjectQuerySchema.extend({
  offset: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(DB_ROW_LIMIT_MAX).default(DB_ROW_LIMIT_DEFAULT),
  sort: z.string().max(200).optional(),
  dir: z.enum(["asc", "desc"]).default("asc"),
});
export type DbRowsQuery = z.infer<typeof DbRowsQuerySchema>;

export const DbResultSchema = z.object({
  columns: z.array(z.object({ name: z.string(), type: z.string().nullable() })),
  /** Cells as JSON values: dates as ISO text, binary as a short hex note, big numbers as text. */
  rows: z.array(z.array(z.unknown())),
  /** More rows exist past the limit (or the page). */
  truncated: z.boolean(),
  /** Rows changed by a write. */
  affectedRows: z.number().int().nullable(),
  /** All rows of a browsed table; estimated says it comes from the engine's statistics. */
  total: z.number().int().nullable(),
  totalEstimated: z.boolean(),
  durationMs: z.number().int(),
  /** mongodb: the documents themselves (Extended JSON, relaxed) for the document view. */
  documents: z.array(z.unknown()).optional(),
});
export type DbResult = z.infer<typeof DbResultSchema>;

export const DbQueryRequestSchema = z
  .object({
    /** SQL, or for mongodb a JSON command: {"collection","op","filter"|"pipeline",...}. */
    query: z.string().min(1).max(DB_QUERY_MAX_CHARS),
    database: z.string().max(200).optional(),
    allowWrites: z.boolean().default(false),
    /** The token a { kind: "confirm" } answer gave, sent back to run the write. */
    confirmToken: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(DB_ROW_LIMIT_MAX).default(DB_ROW_LIMIT_DEFAULT),
    timeoutMs: z.number().int().min(1000).max(DB_TIMEOUT_MAX_MS).default(DB_TIMEOUT_DEFAULT_MS),
  })
  .strict();
export type DbQueryRequest = z.input<typeof DbQueryRequestSchema>;

export const DbRiskSchema = z.enum(["low", "medium", "high"]);
export const DbQueryResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("result"), write: z.boolean(), result: DbResultSchema }),
  z.object({ kind: z.literal("confirm"), risk: DbRiskSchema, summary: z.string(), reason: z.string(), token: z.string(), expiresAt: IsoDateSchema }),
]);
export type DbQueryResponse = z.infer<typeof DbQueryResponseSchema>;

export const DbHistoryEntrySchema = z.object({
  id: z.number().int(),
  query: z.string(),
  database: z.string().nullable(),
  at: IsoDateSchema,
  ok: z.boolean(),
  write: z.boolean(),
  rows: z.number().int().nullable(),
  durationMs: z.number().int().nullable(),
  error: z.string().nullable(),
});
export type DbHistoryEntry = z.infer<typeof DbHistoryEntrySchema>;

// ---------- Vault: your saved secrets, encrypted at rest (additive) ----------
//   GET    /v1/vault       -> VaultSecret[]   (names and metadata only: never the values)
//   POST   /v1/vault       body: CreateVaultSecretRequest -> VaultSecret (201)
//   PATCH  /v1/vault/:id   body: PatchVaultSecretRequest  -> VaultSecret (a new value replaces the old)
//   DELETE /v1/vault/:id   -> 204 (409 while a connection uses it)
//   POST   /v1/vault/:id/reveal body: RevealVaultSecretRequest -> VaultReveal (you asked to see or copy it;
//          the app confirms first and the hub writes it to the audit log)
//   GET    /v1/vault/:id/totp -> VaultTotp (the current authenticator code; the key never leaves)
// A "login" item is a website sign-in: address, username, password, and optionally an
// authenticator (TOTP) key and notes, encrypted like every value.
export const vaultRoutes = {
  listVaultSecrets: "GET /v1/vault",
  createVaultSecret: "POST /v1/vault",
  patchVaultSecret: "PATCH /v1/vault/:id",
  deleteVaultSecret: "DELETE /v1/vault/:id",
  revealVaultSecret: "POST /v1/vault/:id/reveal",
  vaultTotp: "GET /v1/vault/:id/totp",
} as const;

export const VaultSecretKindSchema = z.enum(["login", "password", "connection-string", "token", "other"]);
export type VaultSecretKind = z.infer<typeof VaultSecretKindSchema>;
export const VaultSecretSchema = z.object({
  id: IdSchema,
  name: z.string(),
  kind: VaultSecretKindSchema,
  /** Characters in the value, so you can tell an empty one from a set one. */
  length: z.number().int(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  /** Connections that use it: { id, name }. */
  usedBy: z.array(z.object({ id: IdSchema, name: z.string() })),
  /** login: the site's address and the username (kept in the clear, so lists and matching work). */
  url: z.string().nullable().optional(),
  username: z.string().nullable().optional(),
  /** An authenticator key is saved (GET /totp gives the current code). */
  hasTotp: z.boolean().optional(),
  hasNotes: z.boolean().optional(),
  /** Jarvis may use it for a matching site without asking each time. */
  autoFill: z.boolean().optional(),
  usedAt: IsoDateSchema.nullable().optional(),
});
export type VaultSecret = z.infer<typeof VaultSecretSchema>;
const VaultLoginFields = {
  url: z.string().trim().max(2000).optional(),
  username: z.string().trim().max(500).optional(),
  /** A base32 key or an otpauth://totp/ URI; "" removes it. */
  totp: z.string().trim().max(1000).optional(),
  /** "" removes them. */
  notes: z.string().max(10_000).optional(),
  autoFill: z.boolean().optional(),
};
export const CreateVaultSecretRequestSchema = z
  .object({ name: z.string().trim().min(1).max(80), kind: VaultSecretKindSchema.default("other"), value: z.string().min(1).max(8000), ...VaultLoginFields })
  .strict();
export type CreateVaultSecretRequest = z.input<typeof CreateVaultSecretRequestSchema>;
export const PatchVaultSecretRequestSchema = z
  .object({ name: z.string().trim().min(1).max(80).optional(), kind: VaultSecretKindSchema.optional(), value: z.string().min(1).max(8000).optional(), ...VaultLoginFields })
  .strict();
export type PatchVaultSecretRequest = z.infer<typeof PatchVaultSecretRequestSchema>;
/** why: shown in the audit log ("copy", "show"). */
export const RevealVaultSecretRequestSchema = z.object({ why: z.enum(["show", "copy"]) }).strict();
export type RevealVaultSecretRequest = z.infer<typeof RevealVaultSecretRequestSchema>;
export const VaultRevealSchema = z.object({ value: z.string(), notes: z.string().nullable() });
export type VaultReveal = z.infer<typeof VaultRevealSchema>;
export const VaultTotpSchema = z.object({ code: z.string(), expiresIn: z.number().int(), period: z.number().int() });
export type VaultTotp = z.infer<typeof VaultTotpSchema>;

// ---------- Profile ----------
// PATCH /v1/me body: UpdateMeRequest -> Me   (your display name, shown to everyone on the hub). Additive.
export const profileRoutes = { updateMe: "PATCH /v1/me" } as const;
export const UpdateMeRequestSchema = z.object({ name: z.string().trim().min(1).max(60) }).strict();
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;
