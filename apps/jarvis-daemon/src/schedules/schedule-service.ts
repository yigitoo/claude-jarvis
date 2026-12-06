import { SchedulesSchema, type CreateScheduleRequest, type PatchScheduleRequest, type Schedule, type Task, CreateScheduleRequestSchema, PatchScheduleRequestSchema, type CreateTaskRequest } from "@superskill/protocol";
import { notFound } from "../errors.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { readJsonChecked } from "../util/fs.js";
import { LEGACY_OWNER, type JarvisDb } from "../db/database.js";
import { registerJsonMigration } from "../db/migrate-json.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";
import { nextRun } from "./next-run.js";

/** How often the timer looks for due schedules. A run starts within this of its time. */
export const SCHEDULE_TICK_MS = 20_000;
/** Who a scheduled task says created it. */
export const SCHEDULER_DEVICE = "scheduler";

export interface ScheduleDeps {
  db: JarvisDb;
  /** Starts the run as the schedule's owner. */
  createTask: (req: CreateTaskRequest, by: string, userId: string) => Task;
  /** Throws when the workspace is unknown, or (with userId) not one of that user's projects. */
  checkWorkspace: (id: string, userId?: string) => void;
  clock?: Clock;
  newId?: IdGenerator;
  onError?: (s: Schedule, err: unknown) => void;
  log?: (line: string) => void;
}

interface Owned {
  userId: string;
  s: Schedule;
}

/**
 * Each user's schedules (in the hub database) plus one timer: each due, enabled schedule starts
 * one task, as its owner, and moves to its next time. `as` scopes a call to one user: someone
 * else's schedule is "not found". `as` undefined = the daemon itself (the timer, the local CLI).
 */
export class ScheduleService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly d: ScheduleDeps) {
    this.clock = d.clock ?? systemClock;
    this.newId = d.newId ?? defaultNewId;
  }

  private rows(as?: string): Owned[] {
    const rows = as === undefined ? this.d.db.all<{ user_id: string; data: string }>("SELECT user_id, data FROM schedules") : this.d.db.all<{ user_id: string; data: string }>("SELECT user_id, data FROM schedules WHERE user_id = ?", as);
    const out: Owned[] = [];
    for (const r of rows) {
      try {
        out.push({ userId: r.user_id, s: JSON.parse(r.data) as Schedule });
      } catch {
        this.d.log?.("schedules: skipped an unreadable schedule");
      }
    }
    return out;
  }

  list(as?: string): Schedule[] {
    return this.rows(as)
      .map((r) => r.s)
      .sort((a, b) => (a.nextRunAt ?? "~").localeCompare(b.nextRunAt ?? "~") || a.title.localeCompare(b.title));
  }

  private owned(id: string, as?: string): Owned {
    const r = this.rows(as).find((x) => x.s.id === id);
    if (!r) throw notFound(`Schedule ${id}`);
    return r;
  }

  get(id: string, as?: string): Schedule {
    return this.owned(id, as).s;
  }

  private save(userId: string, s: Schedule): void {
    this.d.db.run("INSERT INTO schedules (id, user_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data", s.id, userId, JSON.stringify(s));
  }

  private next(s: Pick<Schedule, "repeat" | "time" | "weekday" | "enabled">): string | null {
    return s.enabled ? isoAt(nextRun(s, this.clock.now())) : null;
  }

  create(input: CreateScheduleRequest, userId: string = LEGACY_OWNER): Schedule {
    const req = CreateScheduleRequestSchema.parse(input);
    this.d.checkWorkspace(req.workspaceId, userId);
    const now = isoAt(this.clock.now());
    const s: Schedule = { id: this.newId("sch"), ...req, createdAt: now, updatedAt: now, nextRunAt: null, lastRunAt: null, lastTaskId: null };
    s.nextRunAt = this.next(s);
    this.save(userId, s);
    return s;
  }

  patch(id: string, input: PatchScheduleRequest, as?: string): Schedule {
    const body = PatchScheduleRequestSchema.parse(input);
    const cur = this.owned(id, as);
    if (body.workspaceId) this.d.checkWorkspace(body.workspaceId, cur.userId);
    const s: Schedule = { ...cur.s, ...body, updatedAt: isoAt(this.clock.now()) };
    s.nextRunAt = this.next(s);
    this.save(cur.userId, s);
    return s;
  }

  delete(id: string, as?: string): boolean {
    try {
      this.owned(id, as);
    } catch {
      return false;
    }
    this.d.db.run("DELETE FROM schedules WHERE id = ?", id);
    return true;
  }

  /** Whose schedule this is (null if none). */
  ownerOf(id: string): string | null {
    return this.rows().find((x) => x.s.id === id)?.userId ?? null;
  }

  /** Starts the schedule's task now. A due run also moves the schedule to its next time. */
  run(id: string, due = false, as?: string): Task {
    const { userId, s } = this.owned(id, as);
    const task = this.d.createTask({ workspaceId: s.workspaceId, prompt: s.prompt, mode: s.mode, source: "text", ...(s.agent ? { agent: s.agent } : {}) }, SCHEDULER_DEVICE, userId);
    const now = this.clock.now();
    this.save(userId, { ...s, lastRunAt: isoAt(now), lastTaskId: task.id, nextRunAt: due ? this.next(s) : s.nextRunAt });
    return task;
  }

  /** Runs every enabled schedule whose time has come. Missed runs (computer asleep) run once. */
  tick(): void {
    const now = this.clock.now();
    for (const { userId, s } of this.rows()) {
      if (!s.enabled || !s.nextRunAt || Date.parse(s.nextRunAt) > now) continue;
      try {
        this.run(s.id, true);
      } catch (err) {
        // Skip to the next time so a broken schedule does not retry every tick.
        const cur = this.rows().find((x) => x.s.id === s.id);
        if (cur) this.save(userId, { ...cur.s, nextRunAt: this.next(cur.s) });
        this.d.onError?.(s, err);
      }
    }
  }

  start(intervalMs = SCHEDULE_TICK_MS): void {
    if (this.timer) return;
    this.safeTick();
    this.timer = setInterval(() => this.safeTick(), intervalMs);
    this.timer.unref?.();
  }

  /** A tick that can't take the daemon down: a disk or parse error is logged and retried next time. */
  private safeTick(): void {
    try {
      this.tick();
    } catch (err) {
      this.d.log?.(`schedules: tick failed: ${(err as Error).message}`);
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

/** schedules.json from before the database: everything goes to the legacy owner. */
registerJsonMigration({
  name: "schedules",
  source: (p) => p.schedules,
  run: (db, file) => {
    const all = readJsonChecked<Schedule[]>(file, SchedulesSchema, [], (m) => console.error(`jarvis: schedules.json: ${m}`));
    for (const s of all) db.run("INSERT OR IGNORE INTO schedules (id, user_id, data) VALUES (?, ?, ?)", s.id, LEGACY_OWNER, JSON.stringify(s));
    return all.length;
  },
});
