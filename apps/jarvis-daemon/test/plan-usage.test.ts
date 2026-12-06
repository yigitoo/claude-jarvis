import { describe, expect, it } from "vitest";
import { planFromRateLimits } from "../src/agents/claude.js";

describe("plan usage from the SDK's rate limits", () => {
  it("keeps the session, weekly, per-model and extra usage windows", () => {
    const plan = planFromRateLimits("max", {
      five_hour: { utilization: 12, resets_at: "2026-12-06T20:00:00Z" },
      seven_day: { utilization: 30, utilization_precise: 30.4, resets_at: null },
      seven_day_opus: { utilization: 5, resets_at: null },
      seven_day_sonnet: null,
      model_scoped: [{ display_name: "Fable", utilization: 64, resets_at: "2026-12-11T00:00:00Z" }],
      extra_usage: { is_enabled: true, monthly_limit: 50, used_credits: 7.5, utilization: 15, currency: "USD" },
    })!;
    expect(plan.fiveHour?.percent).toBe(12);
    expect(plan.sevenDay?.percent).toBe(30.4);
    expect(plan.models?.map((m) => [m.name, m.percent])).toEqual([
      ["Fable", 64],
      ["Opus", 5],
    ]);
    expect(plan.extraUsage).toEqual({ enabled: true, usedCredits: 7.5, monthlyLimit: 50, percent: 15, currency: "USD" });
  });

  it("is null when no window is known", () => {
    expect(planFromRateLimits(null, { five_hour: null })).toBeNull();
  });
});
