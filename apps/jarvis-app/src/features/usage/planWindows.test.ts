import { describe, expect, it } from "vitest";
import { meterTone, planName, planWindows, resetLabel } from "./planWindows";

describe("plan windows", () => {
  it("lists the reported windows, session first, rounded and clamped", () => {
    const rows = planWindows({ subscription: "max", sevenDay: { percent: 30.4, resetsAt: null }, fiveHour: { percent: 104, resetsAt: null } });
    expect(rows.map((r) => [r.id, r.percent])).toEqual([
      ["fiveHour", 100],
      ["sevenDay", 30],
    ]);
    expect(planWindows({ subscription: null })).toEqual([]);
  });

  it("names the plan", () => {
    expect(planName({ subscription: "max" })).toBe("Max");
    expect(planName({ subscription: null })).toBeNull();
  });

  it("says when a window resets", () => {
    const now = Date.parse("2026-12-06T10:00:00");
    expect(resetLabel(null, now)).toBeNull();
    expect(resetLabel("2026-12-06T09:00:00", now)).toBeNull();
    expect(resetLabel("2026-12-06T14:30:00", now, "en-GB")).toBe("Resets 14:30");
    expect(resetLabel("2026-12-11T02:00:00", now, "en-GB")).toBe("Resets Fri 02:00");
    expect(resetLabel("2026-12-20T02:00:00", now, "en-GB")).toBe("Resets 20 Dec");
  });

  it("warns near the limit", () => {
    expect(meterTone(30)).toBe("ok");
    expect(meterTone(85)).toBe("warn");
    expect(meterTone(100)).toBe("full");
  });
});
