import { afterEach, describe, expect, it, vi } from "vitest";
import { TimerService } from "../src/timers/timer-service.js";
import { timerTools } from "../src/timers/timer-tools.js";

afterEach(() => vi.useRealTimers());

describe("timers", () => {
  it("answers at once and fires later on its own", async () => {
    vi.useFakeTimers();
    const events: unknown[] = [];
    const rang: string[] = [];
    const timers = new TimerService({ bus: { publish: (e) => void events.push(e) }, ring: (l) => void rang.push(l) });
    const [set] = timerTools(timers);
    const out = await set!.run({ seconds: 60, label: "Çay" }, { taskId: "t_abc", workspaceId: null });
    expect(out.text).toMatch(/^Timer tm_/);
    expect(timers.list()).toHaveLength(1);
    expect(events).toEqual([]);
    vi.advanceTimersByTime(60_000);
    expect(events).toEqual([expect.objectContaining({ type: "timer.fired", label: "Çay", taskId: "t_abc" })]);
    expect(rang).toEqual(["Çay"]);
    expect(timers.list()).toEqual([]);
  });

  it("cancels, and refuses out-of-range times", () => {
    vi.useFakeTimers();
    const events: unknown[] = [];
    const timers = new TimerService({ bus: { publish: (e) => void events.push(e) }, ring: () => undefined });
    const t = timers.set({ seconds: 5, label: "x" });
    expect(timers.cancel(t.id)).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(events).toEqual([]);
    expect(() => timers.set({ seconds: 0.1, label: "x" })).toThrow();
    expect(() => timers.set({ seconds: 2 * 86_400, label: "x" })).toThrow();
  });
});
