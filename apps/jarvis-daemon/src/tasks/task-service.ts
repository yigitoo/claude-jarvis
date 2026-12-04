import { isTerminalTaskStatus, type Attachment, type CreateTaskRequest, type JarvisEvent, type Task, type TaskDetail, type TaskPage, type TaskStatus } from "@superskill/protocol";
import type { AgentRegistry } from "../agents/registry.js";
import { CANCELLED_ERROR, CLAUDE_CODE_AGENT_ID } from "../agents/types.js";
import type { ApprovalManager } from "../approvals/approvals.js";
import type { ConfigStore } from "../config/config.js";
import type { WorkspaceConfig } from "../config/schema.js";
import { ProblemCode, ServiceError, conflict, errorMessage, notFound } from "../errors.js";
import type { EventBus } from "../events/bus.js";
import type { JarvisTool } from "../mcp/tool-def.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { newId, type IdGenerator } from "../util/id.js";
import { titleFromPrompt } from "../util/text.js";
import { decodeCursor, encodeCursor } from "./cursor.js";
import type { PermissionGate } from "./permission-gate.js";
import { jarvisInstructions } from "./system-prompt.js";
import { runTask, type RunOutcome } from "./task-runner.js";
import { ACTIVE_STATUSES, type TaskRecord, type TaskStore } from "./task-store.js";

export type FinishedListener = (task: Task, record: TaskRecord, ws: WorkspaceConfig) => void;
/** Brain notes relevant to a prompt (empty string when none). */
export type ContextProvider = (prompt: string, ws: WorkspaceConfig) => string;

export interface TaskServiceDeps {
  store: TaskStore;
  bus: EventBus;
  approvals: ApprovalManager;
  gate: PermissionGate;
  agents: AgentRegistry;
  config: ConfigStore;
  tools: readonly JarvisTool[];
  context: ContextProvider;
  /** Jarvis persona for a task (voice = spoken request); empty or absent = none. */
  persona?: (voice: boolean) => string;
  clock?: Clock;
  newId?: IdGenerator;
}

export interface ListQuery {
  workspaceId?: string;
  status?: TaskStatus;
  cursor?: string;
  limit: number;
}

const RESTART_ERROR = "The Jarvis daemon restarted while this task was running. Send a follow-up to continue.";
const STOPPED_ERROR = "The Jarvis daemon was stopped while this task was running. Send a follow-up to continue.";
const ATTACHMENTS_LOST = "The Jarvis daemon restarted before this task started; its attached images were not kept. Please resend.";

/** Task use cases: create (idempotency handled by caller), queue per workspace, run, cancel, recover. */
export class TaskService {
  private queues = new Map<string, string[]>();
  private running = new Map<string, AbortController>();
  private pendingAttachments = new Map<string, readonly Attachment[]>();
  private finishedListeners: FinishedListener[] = [];
  private stopping = false;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly deps: TaskServiceDeps) {
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
  }

  onFinished(l: FinishedListener): void {
    this.finishedListeners.push(l);
  }

  /** Load persisted tasks, fail interrupted ones, re-queue queued ones, and start logging events per task. */
  start(): void {
    this.deps.bus.subscribe((e) => this.recordEvent(e));
    const records = this.deps.store.all().sort((a, b) => a.task.createdAt.localeCompare(b.task.createdAt));
    for (const rec of records) {
      if (ACTIVE_STATUSES.has(rec.task.status)) this.setStatus(rec, { status: "failed", error: RESTART_ERROR });
      else if (rec.task.status === "queued" && rec.attachmentCount > 0) this.setStatus(rec, { status: "failed", error: ATTACHMENTS_LOST });
      else if (rec.task.status === "queued") this.enqueue(rec.task);
    }
  }

  private taskIdOf(e: JarvisEvent): string | null {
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

  private recordEvent(e: JarvisEvent): void {
    const id = this.taskIdOf(e);
    if (id) this.deps.store.appendEvent(id, e);
  }

  private workspace(id: string): WorkspaceConfig {
    const ws = this.deps.config.workspace(id);
    if (!ws) throw new ServiceError(404, ProblemCode.workspaceNotAllowed, "Unknown workspace", `Workspace "${id}" is not configured on this computer (add it with \`jarvis workspace add\`).`);
    return ws;
  }

  private validateFollowUp(req: CreateTaskRequest, agentId: string): void {
    if (!req.continueTaskId) return;
    const prev = this.deps.store.get(req.continueTaskId);
    if (!prev) throw notFound(`Task ${req.continueTaskId}`);
    if (prev.task.workspaceId !== req.workspaceId) throw conflict("A follow-up must use the same workspace as the task it continues.");
    const prevAgent = prev.task.agent ?? CLAUDE_CODE_AGENT_ID;
    if (prevAgent !== agentId) throw conflict("A follow-up must use the same agent as the task it continues.");
    if (!isTerminalTaskStatus(prev.task.status)) throw conflict("The task being continued is still running; wait for it or cancel it first.");
    if (!this.deps.agents.get(prevAgent).supportsResume) throw conflict("This agent cannot continue previous sessions.");
  }

  create(req: CreateTaskRequest, createdBy: string): Task {
    this.workspace(req.workspaceId);
    const adapter = this.deps.agents.select(req.agent);
    this.validateFollowUp(req, adapter.id);
    const now = isoAt(this.clock.now());
    const task: Task = {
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
      agent: adapter.id,
    };
    const attachments = req.attachments ?? [];
    this.deps.store.put({ task, sessionId: null, events: [], filesTouched: [], attachmentCount: attachments.length, source: req.source });
    if (attachments.length) this.pendingAttachments.set(task.id, attachments);
    this.deps.bus.publish({ type: "task.updated", task });
    this.enqueue(task);
    return task;
  }

  get(id: string): TaskDetail {
    const rec = this.deps.store.get(id);
    if (!rec) throw notFound(`Task ${id}`);
    return { task: rec.task, events: rec.events };
  }

  exists(id: string): boolean {
    return this.deps.store.get(id) !== undefined;
  }

  list(q: ListQuery): TaskPage {
    const after = q.cursor ? decodeCursor(q.cursor) : undefined;
    if (q.cursor && !after) throw new ServiceError(400, ProblemCode.validation, "Invalid cursor");
    const { items, hasMore } = this.deps.store.query({ workspaceId: q.workspaceId, status: q.status, after: after ?? undefined, limit: q.limit });
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
  }

  cancel(id: string): Task {
    const rec = this.deps.store.get(id);
    if (!rec) throw notFound(`Task ${id}`);
    if (rec.task.status === "cancelled") return rec.task;
    if (isTerminalTaskStatus(rec.task.status)) throw conflict(`Task already ${rec.task.status}.`);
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
  refreshApprovalStatus(taskId: string): void {
    const rec = this.deps.store.get(taskId);
    if (!rec || !ACTIVE_STATUSES.has(rec.task.status)) return;
    const next: TaskStatus = this.deps.approvals.hasPending(taskId) ? "waiting_approval" : "running";
    if (next !== rec.task.status) this.setStatus(rec, { status: next });
  }

  private setStatus(rec: TaskRecord, patch: Partial<Pick<Task, "status" | "result" | "error" | "usage">>): void {
    rec.task = { ...rec.task, ...patch, updatedAt: isoAt(this.clock.now()) };
    this.deps.store.put(rec);
    this.deps.bus.publish({ type: "task.updated", task: rec.task });
  }

  private enqueue(task: Task): void {
    const q = this.queues.get(task.workspaceId) ?? [];
    q.push(task.id);
    this.queues.set(task.workspaceId, q);
    this.pump(task.workspaceId);
  }

  /** One running task per workspace; the rest wait in FIFO order. */
  private pump(workspaceId: string): void {
    const busy = [...this.running.keys()].some((id) => this.deps.store.get(id)?.task.workspaceId === workspaceId);
    if (busy) return;
    const next = this.queues.get(workspaceId)?.shift();
    if (!next) return;
    const rec = this.deps.store.get(next);
    if (!rec || rec.task.status !== "queued") return this.pump(workspaceId);
    void this.execute(rec);
  }

  private async execute(rec: TaskRecord): Promise<void> {
    const ac = new AbortController();
    this.running.set(rec.task.id, ac);
    this.setStatus(rec, { status: "running" });
    const outcome = await this.runSafely(rec, ac.signal);
    this.running.delete(rec.task.id);
    this.deps.approvals.endTask(rec.task.id);
    this.finish(rec, outcome, ac.signal.aborted);
    this.pump(rec.task.workspaceId);
  }

  private async runSafely(rec: TaskRecord, signal: AbortSignal): Promise<RunOutcome> {
    try {
      const ws = this.workspace(rec.task.workspaceId);
      const cfg = this.deps.config.get();
      const attachments = this.pendingAttachments.get(rec.task.id) ?? [];
      this.pendingAttachments.delete(rec.task.id);
      const prev = rec.task.continueTaskId ? this.deps.store.get(rec.task.continueTaskId) : undefined;
      const adapter = this.deps.agents.get(rec.task.agent ?? cfg.defaultAgent);
      if (!adapter.supportsApprovals) {
        const refused = await this.deps.gate.admitUngatedAgent({ taskId: rec.task.id, workspacePath: ws.path }, adapter.name, signal);
        if (refused) return { ok: false, result: null, error: refused, usage: null };
      }
      return await runTask(
        {
          record: rec,
          adapter,
          workspacePath: ws.path,
          resumeSessionId: prev?.sessionId ?? null,
          systemAppend: jarvisInstructions(rec.task.mode, cfg.name, this.deps.context(rec.task.prompt, ws), this.deps.persona?.(rec.source === "voice") ?? ""),
          attachments,
          tools: this.deps.tools,
          model: cfg.model,
          maxTurns: cfg.maxTurns,
          signal,
          canUseTool: this.deps.gate.forTask({ taskId: rec.task.id, mode: rec.task.mode, workspacePath: ws.path }),
        },
        this.deps.bus,
      );
    } catch (err) {
      return { ok: false, result: null, error: errorMessage(err), usage: null };
    }
  }

  private finish(rec: TaskRecord, o: RunOutcome, cancelled: boolean): void {
    if (this.stopping) {
      this.setStatus(rec, { status: "failed", result: o.result, error: STOPPED_ERROR, usage: o.usage });
      return;
    }
    const status: TaskStatus = cancelled ? "cancelled" : o.ok ? "succeeded" : "failed";
    this.setStatus(rec, { status, result: o.result, error: cancelled ? CANCELLED_ERROR : o.error, usage: o.usage });
    const ws = this.deps.config.workspace(rec.task.workspaceId);
    if (!ws || cancelled) return;
    for (const l of this.finishedListeners) {
      try {
        l(rec.task, rec, ws);
      } catch {
        // Listeners (brain digest) must never break task completion.
      }
    }
  }

  /** Graceful stop: running tasks end as failed with a clear error; state is flushed. */
  async shutdown(): Promise<void> {
    this.stopping = true;
    for (const [id, ac] of this.running) {
      ac.abort();
      const rec = this.deps.store.get(id);
      if (rec && ACTIVE_STATUSES.has(rec.task.status)) this.setStatus(rec, { status: "failed", error: STOPPED_ERROR });
    }
    this.deps.store.flushAll();
  }
}
