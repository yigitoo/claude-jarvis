import { describe, expect, it } from "vitest";
import { untilLabel } from "./ArchivedSection";

describe("untilLabel", () => {
  const now = Date.parse("2026-12-07T10:00:00Z");
  it("says how long a deleted chat has left", () => {
    expect(untilLabel("2026-12-09T10:00:00Z", now)).toBe("2d 0h");
    expect(untilLabel("2026-12-08T14:30:00Z", now)).toBe("1d 4h");
    expect(untilLabel("2026-12-07T15:10:00Z", now)).toBe("5h");
    expect(untilLabel("2026-12-07T10:12:00Z", now)).toBe("12m");
    expect(untilLabel("2026-12-07T09:00:00Z", now)).toBe("1m");
  });
});
