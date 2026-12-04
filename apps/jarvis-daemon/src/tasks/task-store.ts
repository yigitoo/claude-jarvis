import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { JarvisEvent, Task, TaskStatus } from "@superskill/protocol";
import { TASK_EVENT_LOG_MAX, TASK_FLUSH_DEBOUNCE_MS } from "../constants.js";
import { ensureDir, readJson, writeJson } from "../util/fs.js";

/** Persisted task: the protocol Task plus daemon-private bookkeeping. */
export interface TaskRecord {
  task: Task;
  /** Agent session id, used to resume for follow-ups. */
  sessionId: string | null;
  events: JarvisEvent[];
  filesTouched: string[];
  attachmentCount: number;
}

export const ACTIVE_STATUSES: ReadonlySet<TaskStatus> = new Set(["running", "waiting_approval"]);
export const TERMINAL_STATUSES: ReadonlySet<TaskStatus> = new Set(["succeeded", "failed", "cancelled"]);

export interface TaskQuery {
  workspaceId?: string;
  status?: TaskStatus;
  /** Exclusive cursor: return tasks strictly older than this (createdAt|id). */
  after?: { createdAt: string; id: string };
  limit: number;
}

const newestFirst = (a: Task, b: Task): number => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

function isOlderThan(t: Task, cursor: { createdAt: string; id: string }): boolean {
  return t.createdAt < cursor.createdAt || (t.createdAt === cursor.createdAt && t.id < cursor.id);
}

/** One JSON file per task under tasks/; writes are debounced while a task streams. */
export class TaskStore {
  private records = new Map<string, TaskRecord>();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly dir: string) {
    ensureDir(dir);
  }

  loadAll(): TaskRecord[] {
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith(".json")) continue;
      const rec = readJson<TaskRecord | null>(join(this.dir, f), null);
      if (rec?.task?.id) this.records.set(rec.task.id, rec);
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
    rec.events.push(e);
    if (rec.events.length > TASK_EVENT_LOG_MAX) rec.events.splice(0, rec.events.length - TASK_EVENT_LOG_MAX);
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
    if (rec) writeJson(join(this.dir, `${id}.json`), rec);
  }

  flushAll(): void {
    for (const id of [...this.timers.keys()]) this.flush(id);
  }

  query(q: TaskQuery): { items: Task[]; hasMore: boolean } {
    const filtered = this.all()
      .map((r) => r.task)
      .filter((t) => (!q.workspaceId || t.workspaceId === q.workspaceId) && (!q.status || t.status === q.status))
      .filter((t) => !q.after || isOlderThan(t, q.after))
      .sort(newestFirst);
    return { items: filtered.slice(0, q.limit), hasMore: filtered.length > q.limit };
  }
}
