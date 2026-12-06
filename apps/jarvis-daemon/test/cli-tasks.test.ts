import { describe, expect, it } from "vitest";
import type { Task } from "@superskill/protocol";
import { ago, chatRows, describeTask, parseListArgs } from "../src/cli/commands/tasks.js";

const now = Date.parse("2026-12-06T10:00:00Z");
const task: Task = {
  id: "tsk_1", workspaceId: "ws_1", prompt: "why do tests fail?\nlook at ci", mode: "ask", status: "succeeded", title: "Why do tests fail",
  createdAt: "2026-12-06T09:55:00Z", updatedAt: "2026-12-06T09:56:00Z", createdBy: "terminal", continueTaskId: null,
  result: "A missing env var.", error: null, usage: { durationMs: 42_400, costUsd: 0.12 }, agent: "claude-code",
};

describe("jarvis tasks", () => {
  it("says how long ago", () => {
    expect(ago("2026-12-06T09:59:30Z", now)).toBe("just now");
    expect(ago("2026-12-06T09:55:00Z", now)).toBe("5m ago");
    expect(ago("2026-12-06T07:00:00Z", now)).toBe("3h ago");
    expect(ago("2026-12-04T10:00:00Z", now)).toBe("2d ago");
    expect(ago("2026-12-06T08:20:00Z", now)).toBe("2h ago"); // 1h40m rounds, as the app does
  });

  it("parses list flags and refuses bad ones", () => {
    expect(parseListArgs([])).toEqual({ limit: 15 });
    expect(parseListArgs(["-p", "api", "--limit", "3"])).toEqual({ project: "api", limit: 3 });
    expect(parseListArgs(["--status", "failed", "--limit", "5"])).toEqual({ status: "failed", limit: 5 });
    expect(() => parseListArgs(["--status", "nope"])).toThrow(/--status/);
    expect(() => parseListArgs(["--limit", "99"])).toThrow(/--limit/);
    expect(() => parseListArgs(["--what"])).toThrow(/usage/);
  });

  it("describes a task: prompt, reply, time and cost", () => {
    const lines = describeTask(task, now);
    expect(lines[0]).toBe("Why do tests fail");
    expect(lines[1]).toBe("done · ask · claude-code · started 5m ago · tsk_1");
    expect(lines).toContain("  look at ci");
    expect(lines).toContain("  A missing env var.");
    expect(lines.at(-1)).toBe("Took 42s · $0.12");
  });

  it("leaves the cost out on a subscription", () => {
    const lines = describeTask({ ...task, usage: { durationMs: 1000, costUsd: 0.5, plan: { subscription: "max" } } }, now);
    expect(lines.at(-1)).toBe("Took 1s");
  });
});

describe("chatRows", () => {
  it("lists a chat once, under its first turn's title, at its newest turn", () => {
    const follow: Task = { ...task, id: "tsk_2", title: "yes do it", status: "running", createdAt: "2026-12-06T09:58:00Z", continueTaskId: "tsk_1" };
    const other: Task = { ...task, id: "tsk_3", title: "Other", createdAt: "2026-12-06T09:57:00Z" };
    const rows = chatRows([follow, other, task]);
    expect(rows.map((r) => [r.task.id, r.title, r.turns])).toEqual([["tsk_2", "Why do tests fail", 2], ["tsk_3", "Other", 1]]);
  });
});
