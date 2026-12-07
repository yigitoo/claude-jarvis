import { describe, expect, it } from "vitest";
import { stampLines } from "../src/util/log-time.js";

describe("stampLines", () => {
  const now = new Date("2026-12-07T19:30:00.123Z");

  it("prefixes every line with the ISO time", () => {
    expect(stampLines("Jarvis daemon listening\nComputer name: Mac", now)).toBe("2026-12-07T19:30:00.123Z Jarvis daemon listening\n2026-12-07T19:30:00.123Z Computer name: Mac");
  });

  it("leaves empty lines empty", () => {
    expect(stampLines("a\n\nb", now)).toBe("2026-12-07T19:30:00.123Z a\n\n2026-12-07T19:30:00.123Z b");
  });
});

describe("stampConsole", () => {
  it("formats like console does: %s placeholders, circular objects, without throwing", async () => {
    const { stampConsole } = await import("../src/util/log-time.js");
    const saved = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    const out: string[] = [];
    const err: string[] = [];
    try {
      stampConsole({ out: (s) => out.push(s), err: (s) => err.push(s) });
      console.log("query %s took %dms", "select 1", 12);
      const loop: Record<string, unknown> = { a: 1 };
      loop.self = loop;
      expect(() => console.warn("odd", loop, 10n)).not.toThrow();
    } finally {
      Object.assign(console, saved);
    }
    expect(out[0]).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z query select 1 took 12ms\n$/);
    expect(err[0]).toContain("odd");
    expect(err[0]).toContain("[Circular *1]");
  });
});

describe("shouldStamp", () => {
  it("stamps a log file (launchd), not a terminal or journald (which stamps itself)", async () => {
    const { shouldStamp } = await import("../src/util/log-time.js");
    expect(shouldStamp({ isTTY: false, env: {} })).toBe(true);
    expect(shouldStamp({ isTTY: true, env: {} })).toBe(false);
    expect(shouldStamp({ isTTY: false, env: { JOURNAL_STREAM: "8:12345" } })).toBe(false);
  });
});
