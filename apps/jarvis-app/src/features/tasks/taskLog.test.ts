import { describe, expect, it } from "vitest";
import type { Artifact } from "@superskill/protocol";
import { approval, at, event } from "../../test/fixtures";
import { buildLog, groupLog, mergeEvents } from "./taskLog";

const artifact = (version: number): Artifact => ({
  id: "ar_1", taskId: "t_1", workspaceId: "ws_1", title: "Report", kind: "markdown", version,
  createdAt: at(), updatedAt: at(), placement: "panel", pinned: false,
});

describe("task log", () => {
  it("joins consecutive text and attaches tool results to their call", () => {
    const log = buildLog([
      event({ type: "task.text", taskId: "t_1", text: "Hel" }),
      event({ type: "task.text", taskId: "t_1", text: "lo" }),
      event({ type: "task.tool", taskId: "t_1", toolUseId: "u1", tool: "Read", summary: "a.ts" }),
      event({ type: "task.tool_result", taskId: "t_1", toolUseId: "u1", ok: true, summary: "12 lines" }),
    ]);
    expect(log.map((i) => i.kind)).toEqual(["text", "tool"]);
    expect(log[0]).toMatchObject({ text: "Hello" });
    expect(log[1]).toMatchObject({ tool: "Read", result: { ok: true, summary: "12 lines" } });
  });

  it("updates approvals and artifacts in place, keeping their first position and key", () => {
    const log = buildLog([
      event({ type: "approval.requested", approval: approval() }),
      event({ type: "artifact.updated", artifact: artifact(1) }),
      event({ type: "approval.resolved", approval: approval({ status: "allowed" }) }),
      event({ type: "artifact.updated", artifact: artifact(2) }),
    ]);
    expect(log).toHaveLength(2);
    expect(log[0]).toMatchObject({ kind: "approval", approval: { status: "allowed" } });
    expect(log[1]).toMatchObject({ kind: "artifact", artifact: { version: 2 } });
    expect(log[1]?.key).toMatch(/^r/);
  });

  it("groups consecutive tool calls into one block", () => {
    const blocks = groupLog(
      buildLog([
        event({ type: "task.tool", taskId: "t_1", toolUseId: "u1", tool: "Glob", summary: "*" }),
        event({ type: "task.tool", taskId: "t_1", toolUseId: "u2", tool: "Read", summary: "b" }),
        event({ type: "task.text", taskId: "t_1", text: "done" }),
      ]),
    );
    expect(blocks.map((b) => b.kind)).toEqual(["tools", "text"]);
  });

  it("merges event lists by seq without duplicates", () => {
    const a = event({ type: "task.text", taskId: "t_1", text: "a" });
    const b = event({ type: "task.text", taskId: "t_1", text: "b" });
    expect(mergeEvents([b], [a, b]).map((e) => e.seq)).toEqual([a.seq, b.seq]);
  });
});
