import { describe, expect, it } from "vitest";
import { extraUsageText, meterTone, planName, planWindows, resetLabel } from "./planWindows";

describe("plan windows", () => {
  it("lists the reported windows, session first, rounded and clamped", () => {
    const rows = planWindows({ subscription: "max", sevenDay: { percent: 30.4, resetsAt: null }, fiveHour: { percent: 104, resetsAt: null } });
    expect(rows.map((r) => [r.id, r.percent])).toEqual([
      ["fiveHour", 100],
      ["sevenDay", 30],
    ]);
    expect(planWindows({ subscription: null })).toEqual([]);
    const withModels = planWindows({ subscription: null, sevenDay: { percent: 30, resetsAt: null }, models: [{ name: "Fable", percent: 64.2, resetsAt: null }] });
    expect(withModels.map((r) => [r.label, r.short, r.percent])).toEqual([
      ["Weekly · all models", "Weekly", 30],
      ["Weekly · Fable", "Fable", 64],
    ]);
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

  it("says how much extra usage is spent", () => {
    expect(extraUsageText({ subscription: null, extraUsage: { enabled: true, usedCredits: 7.5, monthlyLimit: 50, percent: 15, currency: "USD" } })).toBe("%15 of the monthly limit");
    expect(extraUsageText({ subscription: null, extraUsage: { enabled: false, usedCredits: 0, monthlyLimit: null, percent: null, currency: null } })).toBeNull();
    expect(extraUsageText({ subscription: null })).toBeNull();
  });

  it("warns near the limit", () => {
    expect(meterTone(30)).toBe("ok");
    expect(meterTone(85)).toBe("warn");
    expect(meterTone(100)).toBe("full");
  });
});
