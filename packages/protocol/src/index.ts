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
  /** "Look at this": camera snapshots / screenshots the agent should see (vision). Max 4, each <= 5 MB decoded. */
  attachments: z.array(z.lazy(() => AttachmentSchema)).max(4).optional(),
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
  z.object({ ...base, type: z.literal("task.tool"), taskId: IdSchema, toolUseId: z.string(), tool: z.string(), summary: z.string() }),
  z.object({ ...base, type: z.literal("task.tool_result"), taskId: IdSchema, toolUseId: z.string(), ok: z.boolean(), summary: z.string() }),
  z.object({ ...base, type: z.literal("approval.requested"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("approval.resolved"), approval: ApprovalSchema }),
  z.object({ ...base, type: z.literal("artifact.updated"), artifact: ArtifactSchema }),
  z.object({ ...base, type: z.literal("artifact.deleted"), artifactId: IdSchema }),
  z.object({ ...base, type: z.literal("action.ran"), actionId: IdSchema, via: z.enum(["tap", "voice", "gesture"]), ok: z.boolean() }),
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
