import { describe, expect, it, vi } from "vitest";
import { LogBuffer, redact } from "../src/logs/log-buffer.js";

describe("LogBuffer", () => {
  it("copies stdout and stderr lines with a level, keeps writing to them, and lets go on release", () => {
    const spy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const logs = new LogBuffer();
    const release = logs.captureConsole();
    try {
      process.stdout.write("listening on 7777\n");
      process.stderr.write("jarvis: moved 3 tasks\n");
      process.stderr.write(Buffer.from("\u001b[31mjarvis: schedule failed: boom\u001b[0m\n"));
      process.stderr.write("warning: careful\nsecond line\n");
      process.stdout.write("Jarvis daemon listening\n");
    } finally {
      release();
      spy.mockRestore();
      out.mockRestore();
    }
    process.stdout.write("");
    expect(logs.recent().map((l) => [l.level, l.text])).toEqual([
      ["info", "listening on 7777"],
      ["info", "jarvis: moved 3 tasks"],
      ["error", "jarvis: schedule failed: boom"],
      ["warn", "warning: careful"],
      ["info", "second line"],
      ["info", "Jarvis daemon listening"],
    ]);
  });

  it("keeps the newest 1000 lines", () => {
    const logs = new LogBuffer();
    for (let i = 0; i < 1200; i++) logs.push("info", `line ${i}`);
    expect(logs.recent(1000)).toHaveLength(1000);
    expect(logs.recent(1)[0]?.text).toBe("line 1199");
  });

  it("never shows a token or password", () => {
    expect(redact("Authorization: Bearer abcdefghijklmnopqrstuvwxyz")).toBe("Authorization: Bearer [redacted]");
    expect(redact('password="hunter2hunter2"')).toBe('password="[redacted]"');
    expect(redact("token=0123456789abcdef rest")).toBe("token=[redacted] rest");
    expect(redact("moved 38 tasks")).toBe("moved 38 tasks");
  });
});
