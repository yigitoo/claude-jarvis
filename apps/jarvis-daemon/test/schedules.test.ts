import { describe, expect, it } from "vitest";
import { join } from "node:path";
import type { CreateTaskRequest, Task } from "@superskill/protocol";
import { nextRun } from "../src/schedules/next-run.js";
import { ScheduleService } from "../src/schedules/schedule-service.js";
import { JarvisDb } from "../src/db/database.js";
import { FakeClock, tmpDir } from "./helpers.js";

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe("nextRun", () => {
  it("daily: today if still ahead, else tomorrow", () => {
    expect(nextRun({ repeat: "daily", time: "09:00", weekday: 1 }, local(2026, 12, 4, 8))).toBe(local(2026, 12, 4, 9));
    expect(nextRun({ repeat: "daily", time: "09:00", weekday: 1 }, local(2026, 12, 4, 9))).toBe(local(2026, 12, 5, 9));
  });
  it("weekdays skip the weekend; weekly lands on its day; hourly on its minute", () => {
    // 2026-12-04 is a Friday.
    expect(nextRun({ repeat: "weekdays", time: "09:00", weekday: 1 }, local(2026, 12, 4, 10))).toBe(local(2026, 12, 7, 9));
    expect(nextRun({ repeat: "weekly", time: "18:30", weekday: 3 }, local(2026, 12, 4, 10))).toBe(local(2026, 12, 9, 18, 30));
    expect(nextRun({ repeat: "hourly", time: "00:15", weekday: 1 }, local(2026, 12, 4, 10, 20))).toBe(local(2026, 12, 4, 11, 15));
  });
});

describe("ScheduleService", () => {
  function setup() {
    const t = tmpDir();
    const clock = new FakeClock(local(2026, 12, 4, 8));
    const created: CreateTaskRequest[] = [];
    const owners: string[] = [];
    const svc = new ScheduleService({
      db: new JarvisDb(join(t.dir, "jarvis.db")),
      clock,
      createTask: (req, _by, userId) => {
        created.push(req);
        owners.push(userId);
        return { id: `t_${created.length}` } as Task;
      },
      checkWorkspace: (id) => {
        if (id !== "ws") throw new Error("unknown workspace");
      },
    });
    return { svc, clock, created, owners, ...t };
  }

  it("runs a due schedule once, then moves it to the next day", () => {
    const { svc, clock, created, cleanup } = setup();
    const s = svc.create({ title: "Morning check", prompt: "run the tests", workspaceId: "ws", repeat: "daily", time: "09:00" });
    expect(s.nextRunAt).toBe(new Date(local(2026, 12, 4, 9)).toISOString());
    svc.tick();
    expect(created).toHaveLength(0);
    clock.t = local(2026, 12, 4, 9, 0) + 5_000;
    svc.tick();
    svc.tick();
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ workspaceId: "ws", prompt: "run the tests", mode: "build" });
    const after = svc.get(s.id);
    expect(after.lastTaskId).toBe("t_1");
    expect(after.nextRunAt).toBe(new Date(local(2026, 12, 5, 9)).toISOString());
    cleanup();
  });

  it("pauses, runs on demand without moving the timer, rejects unknown workspaces, deletes", () => {
    const { svc, clock, created, cleanup } = setup();
    const s = svc.create({ title: "T", prompt: "p", workspaceId: "ws", repeat: "hourly", time: "00:30" });
    expect(svc.patch(s.id, { enabled: false }).nextRunAt).toBeNull();
    clock.t += 3 * 3_600_000;
    svc.tick();
    expect(created).toHaveLength(0);
    svc.run(s.id);
    expect(created).toHaveLength(1);
    expect(svc.get(s.id).nextRunAt).toBeNull();
    expect(() => svc.create({ title: "x", prompt: "p", workspaceId: "nope", repeat: "daily", time: "09:00" })).toThrow(/unknown/);
    expect(svc.delete(s.id)).toBe(true);
    expect(svc.list()).toEqual([]);
    cleanup();
  });

  it("keeps each user's schedules apart and runs them as their owner", () => {
    const { svc, clock, owners, cleanup } = setup();
    const efes = svc.create({ title: "Efe's check", prompt: "p", workspaceId: "ws", repeat: "daily", time: "09:00" }, "efe");
    expect(svc.list("yigit")).toEqual([]);
    expect(svc.list("efe").map((x) => x.id)).toEqual([efes.id]);
    expect(() => svc.get(efes.id, "yigit")).toThrow(/not found/);
    expect(() => svc.patch(efes.id, { enabled: false }, "yigit")).toThrow(/not found/);
    expect(svc.delete(efes.id, "yigit")).toBe(false);
    expect(() => svc.run(efes.id, false, "yigit")).toThrow(/not found/);
    clock.t = local(2026, 12, 4, 9, 0) + 5_000;
    svc.tick();
    expect(owners).toEqual(["efe"]);
    cleanup();
  });
});
