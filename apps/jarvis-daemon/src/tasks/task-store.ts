import type { ClaudeEffort, JarvisEvent, Task, TaskStatus } from "@superskill/protocol";
import { TASK_EVENT_LOG_MAX, TASK_FLUSH_DEBOUNCE_MS } from "../constants.js";
import { LEGACY_OWNER, type JarvisDb } from "../db/database.js";
import { pushBounded } from "../util/array.js";

/** Persisted task: the protocol Task plus daemon-private bookkeeping. */
export interface TaskRecord {
  task: Task;
  /** Agent session id, used to resume for follow-ups. */
  sessionId: string | null;
  events: JarvisEvent[];
  filesTouched: string[];
  attachmentCount: number;
  /** How the request arrived (CreateTaskRequest.source); absent in records written before it was kept. */
  source?: "text" | "voice";
  /** Model and effort the user picked when sending it (CreateTaskRequest); absent = daemon defaults. */
  model?: string;
  effort?: ClaudeEffort;
  /** The user whose chat this is; records from before users belong to LEGACY_OWNER. */
  userId?: string;
}

export const ownerOf = (rec: TaskRecord): string => rec.userId ?? LEGACY_OWNER;

export const ACTIVE_STATUSES: ReadonlySet<TaskStatus> = new Set(["running", "waiting_approval"]);

export interface TaskQuery {
  /** Only this user's tasks; undefined = everyone's (the daemon's own bookkeeping). */
  userId?: string;
  workspaceId?: string;
  status?: TaskStatus;
  /** true: only archived tasks; false: leave them out; undefined: both. */
  archived?: boolean;
  /** Exclusive cursor: return tasks strictly older than this (createdAt|id). */
  after?: { createdAt: string; id: string };
  limit: number;
}

// Plain code-unit order, the same `<` isOlderThan uses: localeCompare ranks mixed-case ids differently
// and made a page boundary skip or repeat a task.
const cmp = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0);
const newestFirst = (a: Task, b: Task): number => cmp(b.createdAt, a.createdAt) || cmp(b.id, a.id);

function isOlderThan(t: Task, cursor: { createdAt: string; id: string }): boolean {
  return t.createdAt < cursor.createdAt || (t.createdAt === cursor.createdAt && t.id < cursor.id);
}

/** Tasks in the hub database (one row each, the record as JSON); writes are debounced while a task streams. */
export class TaskStore {
  private records = new Map<string, TaskRecord>();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly db: JarvisDb) {}

  loadAll(): TaskRecord[] {
    this.records.clear();
    for (const row of this.db.all<{ id: string; record: string }>("SELECT id, record FROM tasks")) {
      // One unreadable row must not stop the daemon: skip it and say so.
      try {
        const rec = JSON.parse(row.record) as TaskRecord;
        if (rec?.task?.id) this.records.set(rec.task.id, rec);
      } catch (err) {
        console.error(`[tasks] task ${row.id} is unreadable: ${(err as Error).message}`);
      }
    }
    return [...this.records.values()];
  }

  maxSeq(): number {
    let max = 0;
    for (const r of this.records.values()) for (const e of r.events) max = Math.max(max, e.seq);
    return max;
  }

  get(id: string): TaskRecord | undefined {
    return this.records.get(id);
  }

  all(): TaskRecord[] {
    return [...this.records.values()];
  }

  /** Insert or replace, persisted immediately. */
  put(rec: TaskRecord): void {
    this.records.set(rec.task.id, rec);
    this.flush(rec.task.id);
  }

  appendEvent(id: string, e: JarvisEvent): void {
    const rec = this.records.get(id);
    if (!rec) return;
    pushBounded(rec.events, e, TASK_EVENT_LOG_MAX);
    this.schedule(id);
  }

  private schedule(id: string): void {
    if (this.timers.has(id)) return;
    const t = setTimeout(() => this.flush(id), TASK_FLUSH_DEBOUNCE_MS);
    t.unref();
    this.timers.set(id, t);
  }

  flush(id: string): void {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
    const rec = this.records.get(id);
    if (!rec) return;
    this.db.run(
      "INSERT INTO tasks (id, user_id, workspace_id, created_at, record) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, workspace_id = excluded.workspace_id, record = excluded.record",
      rec.task.id,
      ownerOf(rec),
      rec.task.workspaceId,
      rec.task.createdAt,
      JSON.stringify(rec),
    );
  }

  delete(id: string): void {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
    this.records.delete(id);
    this.db.run("DELETE FROM tasks WHERE id = ?", id);
  }

  flushAll(): void {
    for (const id of [...this.timers.keys()]) this.flush(id);
  }

  query(q: TaskQuery): { items: Task[]; hasMore: boolean } {
    const filtered = this.all()
      .filter((r) => !q.userId || ownerOf(r) === q.userId)
      .map((r) => r.task)
      .filter((t) => (!q.workspaceId || t.workspaceId === q.workspaceId) && (!q.status || t.status === q.status))
      .filter((t) => q.archived === undefined || Boolean(t.archivedAt) === q.archived)
      .filter((t) => !q.after || isOlderThan(t, q.after))
      .sort(newestFirst);
    return { items: filtered.slice(0, q.limit), hasMore: filtered.length > q.limit };
  }
}
