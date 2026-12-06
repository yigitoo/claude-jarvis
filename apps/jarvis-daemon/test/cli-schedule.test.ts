import { describe, expect, it } from "vitest";
import { scheduleWhen } from "../src/cli/commands/schedule.js";

describe("jarvis schedule", () => {
  it("describes when a schedule runs", () => {
    expect(scheduleWhen({ repeat: "weekdays", time: "08:30", weekday: 1 })).toBe("Weekdays 08:30");
    expect(scheduleWhen({ repeat: "weekly", time: "10:00", weekday: 1 })).toBe("Mondays 10:00");
    expect(scheduleWhen({ repeat: "hourly", time: "00:15", weekday: 1 })).toBe("Hourly at :15");
    expect(scheduleWhen({ repeat: "daily", time: "09:00", weekday: 1 })).toBe("Daily 09:00");
  });
});
