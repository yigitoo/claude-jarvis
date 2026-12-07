import { DEFAULT_CLAUDE_MODEL, TRASH_DAYS, isTerminalTaskStatus, type Attachment, type CreateTaskRequest, type JarvisEvent, type PatchTaskRequest, type Task, type TaskDetail, type TaskPage, type TaskStatus, type TrashTasksResult } from "@superskill/protocol";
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
import { ACTIVE_STATUSES, ownerOf, type TaskRecord, type TaskStore } from "./task-store.js";
import { LEGACY_OWNER } from "../db/database.js";
import { eventTaskId } from "../events/task-of.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the daemon adds to a message before it runs (files from the Library). */
export interface TaskExtraContext {
  attachments?: readonly Attachment[];
  /** Put before the prompt the agent reads (not shown as the user's message). */
  preamble?: string;
}

export type FinishedListener = (task: Task, record: TaskRecord, ws: WorkspaceConfig) => void;
/** Brain notes relevant to a prompt (empty string when none). */
/** Notes for the system prompt; userId = whose task it is (their memory, not the other user's). */
export type ContextProvider = (prompt: string, ws: WorkspaceConfig, userId: string) => string;

export interface TaskServiceDeps {
  store: TaskStore;
  bus: EventBus;
  approvals: ApprovalManager;
  gate: PermissionGate;
  agents: AgentRegistry;
  config: ConfigStore;
  tools: readonly JarvisTool[];
  context: ContextProvider;
  /** Whether a user may start work in a project (membership); absent = everyone may. */
  canUseWorkspace?: (userId: string, workspaceId: string) => boolean;
  /** Jarvis persona for a task (voice = spoken request); empty or absent = none. */
  persona?: (voice: boolean) => string;
  clock?: Clock;
  newId?: IdGenerator;
}

export interface ListQuery {
  /** Only this user's tasks (every API call); undefined = all (the daemon's own bookkeeping). */
  userId?: string;
  workspaceId?: string;
  status?: TaskStatus;
  cursor?: string;
  limit: number;
  /** true: only archived; default: leave archived out. */
  archived?: boolean;
}

/** How long shutdown waits for aborted runs to finish writing. */
const SHUTDOWN_WAIT_MS = 3000;
const RESTART_ERROR = "The Jarvis daemon restarted while this task was running. Send a follow-up to continue.";
const STOPPED_ERROR = "The Jarvis daemon was stopped while this task was running. Send a follow-up to continue.";
const ATTACHMENTS_LOST = "The Jarvis daemon restarted before this task started; its attached images were not kept. Please resend.";

/** Task use cases: create (idempotency handled by caller), queue per workspace, run, cancel, recover. */
export class TaskService {
  private queues = new Map<string, string[]>();
  private running = new Map<string, AbortController>();
  /** In-flight execute() calls, so shutdown can let them write their last events. */
  private executing = new Set<Promise<void>>();
  private pendingAttachments = new Map<string, readonly Attachment[]>();
  /** Library files handed to a message as text, until it runs (lost on restart, like images). */
  private pendingPreambles = new Map<string, string>();
  private finishedListeners: FinishedListener[] = [];
  private readonly removedListeners: Array<(taskId: string) => void> = [];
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

  /** Called after a task is deleted for good (memory cleanup). */
  onRemoved(l: (taskId: string) => void): void {
    this.removedListeners.push(l);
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
    // A deletion isn't logged into the (gone) task; everything else about a task is.
    return e.type === "task.deleted" || e.type === "timer.fired" ? null : eventTaskId(e);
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

  /**
   * The record, if `as` may see it. Someone else's task answers 404, the same as a missing one,
   * so ids don't reveal whether another user's chat exists. `as` undefined = the daemon itself.
   */
  private own(id: string, as?: string): TaskRecord {
    const rec = this.deps.store.get(id);
    if (!rec || (as !== undefined && ownerOf(rec) !== as)) throw notFound(`Task ${id}`);
    return rec;
  }

  /** The user whose chat this task is (null if unknown). */
  ownerOf(id: string): string | null {
    const rec = this.deps.store.get(id);
    return rec ? ownerOf(rec) : null;
  }

  private validateFollowUp(req: CreateTaskRequest, agentId: string, userId: string): void {
    if (!req.continueTaskId) return;
    const prev = this.own(req.continueTaskId, userId);
    if (prev.task.workspaceId !== req.workspaceId) throw conflict("A follow-up must use the same workspace as the task it continues.");
    const prevAgent = prev.task.agent ?? CLAUDE_CODE_AGENT_ID;
    if (prevAgent !== agentId) throw conflict("A follow-up must use the same agent as the task it continues.");
    if (!isTerminalTaskStatus(prev.task.status)) throw conflict("The task being continued is still running; wait for it or cancel it first.");
    if (!this.deps.agents.get(prevAgent).supportsResume) throw conflict("This agent cannot continue previous sessions.");
  }

  /** userId: whose chat it is (the device's user; schedules and actions pass their owner). */
  create(req: CreateTaskRequest, createdBy: string, userId: string = LEGACY_OWNER, extra?: TaskExtraContext): Task {
    this.workspace(req.workspaceId);
    if (this.deps.canUseWorkspace && !this.deps.canUseWorkspace(userId, req.workspaceId)) {
      throw new ServiceError(404, ProblemCode.workspaceNotAllowed, "Unknown workspace", `Workspace "${req.workspaceId}" is not configured on this computer.`);
    }
    const adapter = this.deps.agents.select(req.agent);
    this.validateFollowUp(req, adapter.id, userId);
    const now = isoAt(this.clock.now());
    const task: Task = {
      id: this.newId("t"),
      workspaceId: req.workspaceId,
      prompt: req.prompt,
      mode: req.mode,
      status: "queued",
      // A follow-up keeps its thread's name ("yes, do it" is not a title).
      title: (req.continueTaskId ? this.deps.store.get(req.continueTaskId)?.task.title : undefined) ?? titleFromPrompt(req.prompt),
      createdAt: now,
      updatedAt: now,
      createdBy,
      continueTaskId: req.continueTaskId ?? null,
      result: null,
      error: null,
      usage: null,
      agent: adapter.id,
    };
    const attachments = [...(req.attachments ?? []), ...(extra?.attachments ?? [])];
    const preamble = extra?.preamble ?? "";
    this.deps.store.put({ task, sessionId: null, events: [], filesTouched: [], attachmentCount: attachments.length + (preamble ? 1 : 0), source: req.source, userId, ...(req.model ? { model: req.model } : {}), ...(req.effort ? { effort: req.effort } : {}) });
    if (attachments.length) this.pendingAttachments.set(task.id, attachments);
    if (preamble) this.pendingPreambles.set(task.id, preamble);
    this.deps.bus.publish({ type: "task.updated", task });
    // Continuing an archived chat brings it back, so the new turn isn't a stray row of its own.
    if (req.continueTaskId && this.deps.store.get(req.continueTaskId)?.task.archivedAt) this.update(req.continueTaskId, { archived: false });
    this.enqueue(task);
    return task;
  }

  get(id: string, as?: string): TaskDetail {
    const rec = this.own(id, as);
    return { task: rec.task, events: rec.events };
  }

  exists(id: string, as?: string): boolean {
    const rec = this.deps.store.get(id);
    return rec !== undefined && (as === undefined || ownerOf(rec) === as);
  }

  /** True while a task in this workspace is queued, running or waiting for an approval. */
  hasActive(workspaceId: string): boolean {
    return this.deps.store.all().some((r) => r.task.workspaceId === workspaceId && !isTerminalTaskStatus(r.task.status));
  }

  list(q: ListQuery): TaskPage {
    const after = q.cursor ? decodeCursor(q.cursor) : undefined;
    if (q.cursor && !after) throw new ServiceError(400, ProblemCode.validation, "Invalid cursor");
    const { items, hasMore } = this.deps.store.query({ userId: q.userId, workspaceId: q.workspaceId, status: q.status, archived: q.archived ?? false, after: after ?? undefined, limit: q.limit });
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
  }

  /**
   * The task and every follow-up continuing it (its chat from this turn on). `update` starts it
   * at the chat's first turn so the whole chat changes; `remove` at the turn given, so deleting a
   * later turn keeps the turns before it.
   */
  private threadFrom(id: string): TaskRecord[] {
    const all = this.deps.store.all();
    const children = new Map<string, TaskRecord[]>();
    for (const r of all) {
      const parent = r.task.continueTaskId;
      if (parent) children.set(parent, [...(children.get(parent) ?? []), r]);
    }
    const out: TaskRecord[] = [];
    const seen = new Set<string>();
    const walk = (rec: TaskRecord) => {
      if (seen.has(rec.task.id)) return;
      seen.add(rec.task.id);
      out.push(rec);
      for (const c of children.get(rec.task.id) ?? []) walk(c);
    };
    const root = this.deps.store.get(id);
    if (root) walk(root);
    return out;
  }

  /** Rename, pin or archive a whole chat, asked on any of its turns. Does not touch updatedAt: the history keeps its order. */
  update(id: string, patch: PatchTaskRequest, as?: string): Task {
    // From the chat's first turn, whichever turn was asked: the chat is renamed or archived whole.
    this.own(id, as);
    const thread = this.threadFrom(this.rootId(id));
    const now = this.clock.now();
    // Deleting softly archives the chat until deleteAt; restoring (or un-archiving) clears both.
    const archived = patch.trashed ?? patch.archived;
    const archivedAt = archived !== undefined ? (archived ? isoAt(now) : null) : undefined;
    const deleteAt = archived !== undefined ? (patch.trashed ? isoAt(now + TRASH_DAYS * DAY_MS) : null) : undefined;
    if (patch.title !== undefined || archivedAt !== undefined) {
      for (const rec of thread) {
        const next: Task = { ...rec.task };
        if (patch.title !== undefined) next.title = patch.title;
        if (archivedAt !== undefined) next.archivedAt = archivedAt;
        if (deleteAt !== undefined) next.deleteAt = deleteAt;
        rec.task = next;
        this.deps.store.put(rec);
        this.deps.bus.publish({ type: "task.updated", task: next });
      }
    }
    // Pinning marks the chat's row, which is its first turn, whichever turn it was asked on.
    if (patch.pinned !== undefined) {
      const root = this.deps.store.get(this.rootId(id));
      if (root) {
        root.task = { ...root.task, pinned: patch.pinned };
        this.deps.store.put(root);
        this.deps.bus.publish({ type: "task.updated", task: root.task });
      }
    }
    return this.deps.store.get(id)!.task;
  }

  /** The first turn of the chat a turn belongs to. */
  chatRoot(id: string): string {
    return this.rootId(id);
  }

  private rootId(id: string): string {
    let rec = this.deps.store.get(id);
    const seen = new Set<string>();
    while (rec?.task.continueTaskId && !seen.has(rec.task.id)) {
      seen.add(rec.task.id);
      const parent = this.deps.store.get(rec.task.continueTaskId);
      if (!parent) break;
      rec = parent;
    }
    return rec?.task.id ?? id;
  }

  /**
   * Deletes all of a user's finished chats in a project softly: each goes to Archived and is
   * removed for good TRASH_DAYS later (see `purgeExpired`). A chat with a turn still running is skipped.
   */
  trashAll(userId: string, workspaceId: string): TrashTasksResult {
    const now = this.clock.now();
    const deleteAt = isoAt(now + TRASH_DAYS * DAY_MS);
    let trashed = 0;
    let skipped = 0;
    const roots = this.deps.store.all().filter((r) => !r.task.continueTaskId && ownerOf(r) === userId && r.task.workspaceId === workspaceId && !r.task.deleteAt);
    for (const root of roots) {
      const thread = this.threadFrom(root.task.id);
      if (thread.some((r) => !isTerminalTaskStatus(r.task.status))) {
        skipped++;
        continue;
      }
      for (const rec of thread) {
        rec.task = { ...rec.task, archivedAt: rec.task.archivedAt ?? isoAt(now), deleteAt };
        this.deps.store.put(rec);
        this.deps.bus.publish({ type: "task.updated", task: rec.task });
      }
      trashed++;
    }
    return { trashed, skipped, deleteAt };
  }

  /** Removes for good the deleted chats whose time in Archived is up. Returns how many chats went. */
  purgeExpired(): number {
    const now = this.clock.now();
    const due = this.deps.store.all().filter((r) => !r.task.continueTaskId && r.task.deleteAt && Date.parse(r.task.deleteAt) <= now);
    let n = 0;
    for (const root of due) {
      try {
        this.remove(root.task.id);
        n++;
      } catch (err) {
        console.error(`jarvis: removing deleted chat ${root.task.id} failed: ${errorMessage(err)}`);
      }
    }
    return n;
  }

  /** Deletes a finished task, the follow-ups continuing it, and their logs for good. */
  remove(id: string, as?: string): void {
    this.own(id, as);
    const thread = this.threadFrom(id);
    if (thread.length === 0) throw notFound(`Task ${id}`);
    if (thread.some((r) => !isTerminalTaskStatus(r.task.status))) throw conflict("A turn of this chat is still running; cancel it first.");
    for (const rec of [...thread].reverse()) {
      const taskId = rec.task.id;
      const owner = ownerOf(rec);
      this.deps.store.delete(taskId);
      // Said to the owner by name: once the record is gone, the stream can't look it up.
      this.deps.bus.publish({ type: "task.deleted", taskId }, [owner]);
      for (const l of this.removedListeners) {
        try {
          l(taskId);
        } catch (err) {
          console.error(`jarvis: cleanup after deleting task ${taskId} failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  }

  cancel(id: string, as?: string): Task {
    const rec = this.own(id, as);
    if (rec.task.status === "cancelled") return rec.task;
    if (isTerminalTaskStatus(rec.task.status)) throw conflict(`Task already ${rec.task.status}.`);
    if (rec.task.status === "queued") {
      const q = this.queues.get(rec.task.workspaceId) ?? [];
      this.queues.set(rec.task.workspaceId, q.filter((x) => x !== id));
      this.pendingAttachments.delete(id);
      this.pendingPreambles.delete(id);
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
    const run = this.execute(rec).finally(() => this.executing.delete(run));
    this.executing.add(run);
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
      const promptPrefix = this.pendingPreambles.get(rec.task.id) ?? "";
      this.pendingPreambles.delete(rec.task.id);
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
          host: ws.host ?? null,
          resumeSessionId: prev?.sessionId ?? null,
          systemAppend: jarvisInstructions(rec.task.mode, cfg.name, this.deps.context(rec.task.prompt, ws, ownerOf(rec)), this.deps.persona?.(rec.source === "voice") ?? "", cfg.agents.claude.chrome && !ws.host && (rec.task.agent ?? cfg.defaultAgent) === CLAUDE_CODE_AGENT_ID, ws.host ?? null),
          attachments,
          promptPrefix,
          tools: this.deps.tools,
          model: rec.model ?? cfg.model ?? DEFAULT_CLAUDE_MODEL,
          maxTurns: cfg.maxTurns,
          effort: rec.effort ?? cfg.effort,
          browser: cfg.agents.claude.chrome && !ws.host,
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
    // Give aborted runs a moment to record how they ended, but never hold the exit for long.
    await Promise.race([Promise.allSettled([...this.executing]), new Promise((r) => setTimeout(r, SHUTDOWN_WAIT_MS).unref?.())]);
    this.deps.store.flushAll();
  }
}
