/**
 * The only module that knows the daemon's endpoints. Every response is validated with
 * the zod schemas from @superskill/protocol, so contract drift fails loudly here.
 */
import { z } from "zod";
import {
  ActionSchema,
  ApprovalSchema,
  ArtifactContentSchema,
  ArtifactSchema,
  BrainPageDetailSchema,
  BrainPageSchema,
  CreateTaskRequestSchema,
  DeviceSchema,
  HealthSchema,
  PairRequestSchema,
  PairResponseSchema,
  ResolveApprovalRequestSchema,
  RunActionRequestSchema,
  RunActionResponseSchema,
  TaskDetailSchema,
  TaskPageSchema,
  TaskSchema,
  WorkspaceSchema,
  GestureBindingsSchema,
  IDEMPOTENCY_KEY_HEADER,
  LAST_EVENT_ID_HEADER,
  type Approval,
  type GestureBinding,
  type TaskStatus,
  PatchArtifactRequestSchema,
  type PatchArtifactRequest,
  SpeechStatusSchema,
  TranscriptionResultSchema,
  type TranscriptionQuery,
  TtsRequestSchema,
  TtsStatusSchema,
  type TtsRequest,
} from "@superskill/protocol";
import { createHttp, type HttpOptions } from "./http";

export interface ListTasksParams {
  workspaceId?: string;
  status?: TaskStatus;
  cursor?: string;
  limit?: number;
}

export function createApiClient(opts: HttpOptions = {}) {
  const http = createHttp(opts);
  const id = (value: string) => ({ params: { id: value } });

  return {
    health: (signal?: AbortSignal) => http.json(HealthSchema, "health", { signal }),
    pair: (req: z.input<typeof PairRequestSchema>) => http.json(PairResponseSchema, "pair", { body: PairRequestSchema.parse(req) }),

    devices: () => http.json(z.array(DeviceSchema), "devices"),
    revokeDevice: (deviceId: string) => http.empty("revokeDevice", id(deviceId)),
    workspaces: () => http.json(z.array(WorkspaceSchema), "workspaces"),

    listTasks: (p: ListTasksParams = {}) => http.json(TaskPageSchema, "listTasks", { query: { ...p } }),
    getTask: (taskId: string) => http.json(TaskDetailSchema, "getTask", id(taskId)),
    /** Reuse the same key when retrying the same submission: the daemon returns the same task. */
    createTask: (req: z.input<typeof CreateTaskRequestSchema>, idempotencyKey: string) =>
      http.json(TaskSchema, "createTask", { body: CreateTaskRequestSchema.parse(req), headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } }),
    cancelTask: (taskId: string) => http.json(TaskSchema, "cancelTask", id(taskId)),

    listApprovals: (status: Approval["status"] = "pending") => http.json(z.array(ApprovalSchema), "listApprovals", { query: { status } }),
    resolveApproval: (approvalId: string, req: z.input<typeof ResolveApprovalRequestSchema>) =>
      http.json(ApprovalSchema, "resolveApproval", { ...id(approvalId), body: ResolveApprovalRequestSchema.parse(req) }),

    brainSearch: (q: string, limit = 30) => http.json(z.array(BrainPageSchema), "brainSearch", { query: { q, limit } }),
    brainPage: (slug: string) => http.json(BrainPageDetailSchema, "brainPage", { params: { slug } }),

    listActions: () => http.json(z.array(ActionSchema), "listActions"),
    runAction: (actionId: string, req: z.input<typeof RunActionRequestSchema>) =>
      http.json(RunActionResponseSchema, "runAction", { ...id(actionId), body: RunActionRequestSchema.parse(req) }),
    getGestures: () => http.json(GestureBindingsSchema, "getGestures"),
    putGestures: (bindings: GestureBinding[]) => http.json(GestureBindingsSchema, "putGestures", { body: GestureBindingsSchema.parse(bindings) }),

    listArtifacts: (q: { taskId?: string; pinned?: boolean } = {}) => http.json(z.array(ArtifactSchema), "listArtifacts", { query: q }),
    getArtifact: (artifactId: string) => http.json(ArtifactContentSchema, "getArtifact", id(artifactId)),
    viewArtifactHtml: (artifactId: string, signal?: AbortSignal) => http.text("viewArtifact", { ...id(artifactId), signal }),
    patchArtifact: (artifactId: string, patch: PatchArtifactRequest) =>
      http.json(ArtifactSchema, "patchArtifact", { ...id(artifactId), body: PatchArtifactRequestSchema.parse(patch) }),
    deleteArtifact: (artifactId: string) => http.empty("deleteArtifact", id(artifactId)),

    speechStatus: (signal?: AbortSignal) => http.json(SpeechStatusSchema, "speechStatus", { signal }),
    /** Local speech-to-text on the computer: a 16 kHz mono WAV in, text out. */
    transcribe: (wav: Uint8Array<ArrayBuffer>, q: TranscriptionQuery = {}, signal?: AbortSignal) =>
      http.json(TranscriptionResultSchema, "transcribe", { query: { ...q }, raw: { data: wav, type: "audio/wav" }, signal }),

    /** Text-to-speech on the computer (Kokoro), or which provider the app should use instead. */
    ttsStatus: (signal?: AbortSignal) => http.json(TtsStatusSchema, "ttsStatus", { signal }),
    /** One sentence (or a few) in, audio/wav out. Errors: 503 tts_unavailable, 422 tts_language_unsupported, 502 tts_failed. */
    synthesize: (req: TtsRequest, signal?: AbortSignal) => http.bytes("synthesize", { body: TtsRequestSchema.parse(req), signal, headers: { Accept: "audio/wav, application/problem+json" } }),

    /** Raw streaming response for GET /v1/events (consumed by features/live/stream.ts). */
    openEvents: (lastEventId: string | null, signal: AbortSignal) =>
      http.send("events", {
        signal,
        headers: { Accept: "text/event-stream", ...(lastEventId ? { [LAST_EVENT_ID_HEADER]: lastEventId } : {}) },
      }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
