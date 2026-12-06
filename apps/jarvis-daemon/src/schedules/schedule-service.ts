import { SchedulesSchema, type CreateScheduleRequest, type PatchScheduleRequest, type Schedule, type Task, CreateScheduleRequestSchema, PatchScheduleRequestSchema, type CreateTaskRequest } from "@superskill/protocol";
import { notFound } from "../errors.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { readJsonChecked, writeJson } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";
import { nextRun } from "./next-run.js";

/** How often the timer looks for due schedules. A run starts within this of its time. */
export const SCHEDULE_TICK_MS = 20_000;
/** Who a scheduled task says created it. */
export const SCHEDULER_DEVICE = "scheduler";

export interface ScheduleDeps {
  file: string;
  createTask: (req: CreateTaskRequest, by: string) => Task;
  /** Throws when the workspace is unknown. */
  checkWorkspace: (id: string) => void;
  clock?: Clock;
  newId?: IdGenerator;
  onError?: (s: Schedule, err: unknown) => void;
  log?: (line: string) => void;
}

/** schedules.json plus a timer: each due, enabled schedule starts one task and moves to its next time. */
export class ScheduleService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly d: ScheduleDeps) {
    this.clock = d.clock ?? systemClock;
    this.newId = d.newId ?? defaultNewId;
  }

  list(): Schedule[] {
    const all = readJsonChecked<Schedule[]>(this.d.file, SchedulesSchema, [], (m) => this.d.log?.(`schedules: ${m}`));
    return all.sort((a, b) => (a.nextRunAt ?? "~").localeCompare(b.nextRunAt ?? "~") || a.title.localeCompare(b.title));
  }

  get(id: string): Schedule {
    const s = this.list().find((x) => x.id === id);
    if (!s) throw notFound(`Schedule ${id}`);
    return s;
  }

  private save(all: Schedule[]): void {
    writeJson(this.d.file, all);
  }

  private next(s: Pick<Schedule, "repeat" | "time" | "weekday" | "enabled">): string | null {
    return s.enabled ? isoAt(nextRun(s, this.clock.now())) : null;
  }

  create(input: CreateScheduleRequest): Schedule {
    const req = CreateScheduleRequestSchema.parse(input);
    this.d.checkWorkspace(req.workspaceId);
    const now = isoAt(this.clock.now());
    const s: Schedule = { id: this.newId("sch"), ...req, createdAt: now, updatedAt: now, nextRunAt: null, lastRunAt: null, lastTaskId: null };
    s.nextRunAt = this.next(s);
    this.save([...this.list(), s]);
    return s;
  }

  patch(id: string, input: PatchScheduleRequest): Schedule {
    const body = PatchScheduleRequestSchema.parse(input);
    const all = this.list();
    const i = all.findIndex((x) => x.id === id);
    if (i < 0) throw notFound(`Schedule ${id}`);
    if (body.workspaceId) this.d.checkWorkspace(body.workspaceId);
    const s: Schedule = { ...all[i]!, ...body, updatedAt: isoAt(this.clock.now()) };
    s.nextRunAt = this.next(s);
    all[i] = s;
    this.save(all);
    return s;
  }

  delete(id: string): boolean {
    const all = this.list();
    const rest = all.filter((x) => x.id !== id);
    if (rest.length === all.length) return false;
    this.save(rest);
    return true;
  }

  /** Starts the schedule's task now. A due run also moves the schedule to its next time. */
  run(id: string, due = false): Task {
    const all = this.list();
    const i = all.findIndex((x) => x.id === id);
    if (i < 0) throw notFound(`Schedule ${id}`);
    const s = all[i]!;
    const task = this.d.createTask({ workspaceId: s.workspaceId, prompt: s.prompt, mode: s.mode, source: "text", ...(s.agent ? { agent: s.agent } : {}) }, SCHEDULER_DEVICE);
    const now = this.clock.now();
    all[i] = { ...s, lastRunAt: isoAt(now), lastTaskId: task.id, nextRunAt: due ? this.next(s) : s.nextRunAt };
    this.save(all);
    return task;
  }

  /** Runs every enabled schedule whose time has come. Missed runs (computer asleep) run once. */
  tick(): void {
    const now = this.clock.now();
    for (const s of this.list()) {
      if (!s.enabled || !s.nextRunAt || Date.parse(s.nextRunAt) > now) continue;
      try {
        this.run(s.id, true);
      } catch (err) {
        // Skip to the next time so a broken schedule does not retry every tick.
        const all = this.list();
        const i = all.findIndex((x) => x.id === s.id);
        if (i >= 0) {
          all[i] = { ...all[i]!, nextRunAt: this.next(all[i]!) };
          this.save(all);
        }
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
