import { describe, expect, it } from "vitest";
import { CreateScheduleRequestSchema } from "@superskill/protocol";
import { SCHEDULE_PRESETS } from "./presets";

describe("schedule presets", () => {
  it("are valid schedules once a project is picked", () => {
    for (const { when: _when, ...p } of SCHEDULE_PRESETS) {
      expect(CreateScheduleRequestSchema.safeParse({ ...p, workspaceId: "ws_1" }).success).toBe(true);
    }
  });
});
