import { describe, expect, it } from "vitest";
import { nextText, whenText } from "./labels";

describe("schedule labels", () => {
  it("says when it repeats", () => {
    expect(whenText({ repeat: "daily", time: "09:00", weekday: 1 })).toBe("Every day at 09:00");
    expect(whenText({ repeat: "weekly", time: "18:30", weekday: 1 })).toBe("Mondays at 18:30");
    expect(whenText({ repeat: "hourly", time: "00:15", weekday: 1 })).toBe("Every hour at :15");
  });
  it("says when it runs next, or that it is paused", () => {
    const now = new Date(2026, 11, 5, 8, 0).getTime();
    expect(nextText(null, now)).toBe("Paused");
    expect(nextText(new Date(2026, 11, 5, 9, 0).toISOString(), now)).toBe("Next today 09:00");
    expect(nextText(new Date(2026, 11, 6, 9, 0).toISOString(), now)).toBe("Next tomorrow 09:00");
  });
});
