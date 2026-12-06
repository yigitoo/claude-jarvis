import { describe, expect, it } from "vitest";
import { logSource, parseLogsArgs } from "../src/cli/commands/logs.js";

const o = { lines: 20, follow: true };

describe("jarvis logs", () => {
  it("parses -n and -f", () => {
    expect(parseLogsArgs([])).toEqual({ lines: 50, follow: false });
    expect(parseLogsArgs(["-n", "20", "-f"])).toEqual(o);
    expect(() => parseLogsArgs(["-n", "0"])).toThrow(/-n/);
    expect(() => parseLogsArgs(["--tail"])).toThrow(/usage/);
  });

  it("tails the launchd log on macOS, the newest of the two files", () => {
    const at: Record<string, number> = { "/h/Library/Logs/jarvis.log": 5, "/h/.jarvis/daemon.log": 9 };
    const src = logSource("darwin", "/h", "/h/.jarvis", (p) => at[p] ?? null)!;
    expect(src.args(o)).toEqual(["-n", "20", "-F", "/h/.jarvis/daemon.log"]);
    const launchd = logSource("darwin", "/h", "/h/.jarvis", (p) => (p.includes("Library") ? 1 : null))!;
    expect(launchd.where).toBe("/h/Library/Logs/jarvis.log");
  });

  it("reads the user journal on Linux when there is no file, and gives up elsewhere", () => {
    const src = logSource("linux", "/h", "/h/.jarvis", () => null)!;
    expect(src.cmd).toBe("journalctl");
    expect(src.args(o)).toEqual(["--user", "-u", "jarvis.service", "-n", "20", "--no-pager", "-f"]);
    expect(logSource("darwin", "/h", "/h/.jarvis", () => null)).toBeNull();
  });
});
