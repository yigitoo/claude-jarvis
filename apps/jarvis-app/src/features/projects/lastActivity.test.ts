import { describe, expect, it } from "vitest";
import { task } from "../../test/fixtures";
import { lastActivityByWorkspace } from "./lastActivity";

describe("lastActivityByWorkspace", () => {
  it("keeps the newest update per workspace", () => {
    const map = lastActivityByWorkspace([
      task({ id: "a", workspaceId: "w1", updatedAt: "2026-12-01T10:00:00Z" }),
      task({ id: "b", workspaceId: "w1", updatedAt: "2026-12-03T10:00:00Z" }),
      task({ id: "c", workspaceId: "w2", updatedAt: "2026-11-30T10:00:00Z" }),
    ]);
    expect(map.get("w1")).toBe("2026-12-03T10:00:00Z");
    expect(map.get("w2")).toBe("2026-11-30T10:00:00Z");
    expect(map.has("w3")).toBe(false);
  });
});
