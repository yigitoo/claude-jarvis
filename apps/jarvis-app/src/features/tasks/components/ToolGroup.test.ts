import { describe, expect, it } from "vitest";
import { groupLabel } from "./ToolGroup";

const t = (tool: string) => ({ kind: "tool" as const, key: tool, toolUseId: tool, tool, summary: tool, result: null });

describe("groupLabel", () => {
  it("says commands when every step is a shell command", () => {
    expect(groupLabel([t("Bash")])).toBe("Ran 1 command");
    expect(groupLabel([t("Bash"), t("Bash")])).toBe("Ran 2 commands");
  });
  it("says steps for a mix", () => {
    expect(groupLabel([t("Bash"), t("Read"), t("Edit")])).toBe("3 steps");
  });
});
