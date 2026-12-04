import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { materializeAttachments } from "../src/agents/attachments.js";

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("materializeAttachments", () => {
  it("writes images for the run and removes them on cleanup", () => {
    const cwd = mkdtempSync(join(tmpdir(), "jarvis-att-"));
    const m = materializeAttachments(cwd, "t_1", [{ kind: "image", mediaType: "image/png", dataBase64: PNG_1PX, caption: "chart" }]);
    const file = join(cwd, ".jarvis", "tmp", "t_1-1.png");
    expect(existsSync(file)).toBe(true);
    expect(m.preamble).toContain(join(".jarvis", "tmp", "t_1-1.png"));
    expect(m.preamble).toContain("(chart)");
    m.cleanup();
    expect(existsSync(file)).toBe(false);
  });

  it("is a no-op without attachments", () => {
    const m = materializeAttachments(tmpdir(), "t_2", []);
    expect(m.preamble).toBe("");
    expect(() => m.cleanup()).not.toThrow();
  });
});
