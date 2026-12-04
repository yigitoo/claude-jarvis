/**
 * The only module that talks to the daemon. Every response is validated with the
 * frozen zod schemas from @superskill/protocol, so a contract drift fails loudly here
 * instead of rendering garbage.
 */
import { z } from "zod";
import {
  API_PREFIX,
  ApprovalSchema,
  BrainPageSchema,
  CreateTaskRequestSchema,
  DeviceSchema,
  HealthSchema,
  PairRequestSchema,
  PairResponseSchema,
  ProblemSchema,
  ResolveApprovalRequestSchema,
  TaskDetailSchema,
  TaskPageSchema,
  TaskSchema,
  WorkspaceSchema,
  type Approval,
  type BrainPage,
  type CreateTaskRequest,
  type Device,
  type Health,
  type PairRequest,
  type PairResponse,
  type Problem,
  type ResolveApprovalRequest,
  type Task,
  type TaskDetail,
  type TaskPage,
  type TaskStatus,
  type Workspace,
} from "@superskill/protocol";
import { credentials } from "./auth";

/** Not in the protocol as a schema (only as a comment): GET /v1/brain/pages/:slug. */
export const BrainPageDetailSchema = z.object({
  page: BrainPageSchema,
  markdown: z.string(),
  backlinks: z.array(z.string()),
});
export type BrainPageDetail = z.infer<typeof BrainPageDetailSchema>;

export type ApiErrorKind = "network" | "http" | "invalid_response";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status: number | null = null,
    readonly problem: Problem | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
  get code(): string | undefined {
    return this.problem?.code;
  }
  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

export interface ClientOptions {
  /** Origin of the daemon. "" = same origin (the daemon serves this app). */
  baseUrl?: string;
  getToken?: () => string | null;
  fetch?: typeof fetch;
  /** Called on any 401 so the app can drop the credential and return to pairing. */
  onUnauthorized?: () => void;
}

export interface ListTasksParams {
  workspaceId?: string;
  status?: TaskStatus;
  cursor?: string;
  limit?: number;
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback for very old WebViews (randomUUID needs a secure context).
  return "k" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function createApiClient(opts: ClientOptions = {}) {
  const base = (opts.baseUrl ?? "").replace(/\/$/, "");
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  function url(path: string, query?: Record<string, string | number | undefined>): string {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== "") q.set(k, String(v));
    const qs = q.toString();
    return `${base}${API_PREFIX}${path}${qs ? `?${qs}` : ""}`;
  }

  function headers(extra?: Record<string, string>, auth = true): Headers {
    const h = new Headers({ Accept: "application/json", ...extra });
    const token = auth ? opts.getToken?.() : null;
    if (token) h.set("Authorization", `Bearer ${token}`);
    return h;
  }

  async function toError(res: Response): Promise<ApiError> {
    let problem: Problem | null = null;
    try {
      const body: unknown = await res.json();
      const parsed = ProblemSchema.safeParse(body);
      if (parsed.success) problem = parsed.data;
    } catch {
      /* not JSON */
    }
    if (res.status === 401) opts.onUnauthorized?.();
    const msg = problem?.detail ?? problem?.title ?? `Request failed (${res.status})`;
    return new ApiError("http", msg, res.status, problem);
  }

  async function request<S extends z.ZodTypeAny>(
    schema: S | null,
    method: string,
    path: string,
    init: { query?: Record<string, string | number | undefined>; body?: unknown; headers?: Record<string, string>; auth?: boolean; signal?: AbortSignal } = {},
  ): Promise<z.infer<S>> {
    let res: Response;
    try {
      res = await doFetch(url(path, init.query), {
        method,
        headers: headers(
          init.body !== undefined ? { "Content-Type": "application/json", ...init.headers } : init.headers,
          init.auth ?? true,
        ),
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: init.signal,
        cache: "no-store",
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      throw new ApiError("network", "Can't reach your computer.");
    }
    if (!res.ok) throw await toError(res);
    if (schema === null || res.status === 204) return undefined as z.infer<S>;
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new ApiError("invalid_response", "The computer sent a response this app can't read.", res.status);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "invalid_response",
        `Unexpected response from ${method} ${path}: ${parsed.error.issues[0]?.message ?? "invalid"}`,
        res.status,
      );
    }
    return parsed.data;
  }

  return {
    health: (signal?: AbortSignal): Promise<Health> =>
      request(HealthSchema, "GET", "/health", { auth: false, signal }),

    pair: (req: PairRequest): Promise<PairResponse> =>
      request(PairResponseSchema, "POST", "/pair", { body: PairRequestSchema.parse(req), auth: false }),

    devices: (): Promise<Device[]> => request(z.array(DeviceSchema), "GET", "/devices"),
    revokeDevice: (id: string): Promise<void> =>
      request(null, "DELETE", `/devices/${encodeURIComponent(id)}`),

    workspaces: (): Promise<Workspace[]> => request(z.array(WorkspaceSchema), "GET", "/workspaces"),

    listTasks: (p: ListTasksParams = {}): Promise<TaskPage> =>
      request(TaskPageSchema, "GET", "/tasks", { query: { ...p } }),
    getTask: (id: string): Promise<TaskDetail> =>
      request(TaskDetailSchema, "GET", `/tasks/${encodeURIComponent(id)}`),
    /** Pass the same idempotencyKey when retrying the same submission. */
    createTask: (req: z.input<typeof CreateTaskRequestSchema>, idempotencyKey: string): Promise<Task> =>
      request(TaskSchema, "POST", "/tasks", {
        body: CreateTaskRequestSchema.parse(req) satisfies CreateTaskRequest,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    cancelTask: (id: string): Promise<Task> =>
      request(TaskSchema, "POST", `/tasks/${encodeURIComponent(id)}/cancel`),

    listApprovals: (status: Approval["status"] = "pending"): Promise<Approval[]> =>
      request(z.array(ApprovalSchema), "GET", "/approvals", { query: { status } }),
    resolveApproval: (id: string, req: z.input<typeof ResolveApprovalRequestSchema>): Promise<Approval> =>
      request(ApprovalSchema, "POST", `/approvals/${encodeURIComponent(id)}`, {
        body: ResolveApprovalRequestSchema.parse(req) satisfies ResolveApprovalRequest,
      }),

    brainSearch: (q: string, limit = 30): Promise<BrainPage[]> =>
      request(z.array(BrainPageSchema), "GET", "/brain/search", { query: { q, limit } }),
    brainPage: (slug: string): Promise<BrainPageDetail> =>
      request(BrainPageDetailSchema, "GET", `/brain/pages/${encodeURIComponent(slug)}`),

    /** Raw streaming request for GET /v1/events (see lib/stream.ts). */
    openEvents: (lastEventId: string | null, signal: AbortSignal): Promise<Response> => {
      const h = headers({ Accept: "text/event-stream" });
      if (lastEventId) h.set("Last-Event-ID", lastEventId);
      return doFetch(url("/events"), { headers: h, signal, cache: "no-store" });
    },
    toError,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const api = createApiClient({
  getToken: () => credentials.get()?.token ?? null,
  onUnauthorized: () => credentials.clear(),
});
