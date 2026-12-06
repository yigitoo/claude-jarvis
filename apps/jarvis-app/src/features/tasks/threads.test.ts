import { describe, expect, it } from "vitest";
import type { Task } from "@superskill/protocol";
import { task as fixture } from "../../test/fixtures";
import { chatHeads, groupThreads } from "./threads";

const task = (id: string, at: string, continueTaskId: string | null = null): Task => ({
  id,
  workspaceId: "w",
  prompt: id,
  mode: "build",
  status: "succeeded",
  title: id,
  createdAt: at,
  updatedAt: at,
  createdBy: "d",
  continueTaskId,
  result: null,
  error: null,
  usage: null,
});

describe("groupThreads", () => {
  it("puts follow-up chains under their root, newest thread first", () => {
    const list = [task("c", "2026-12-05T03:00:00Z", "b"), task("x", "2026-12-05T02:30:00Z"), task("b", "2026-12-05T02:00:00Z", "a"), task("a", "2026-12-05T01:00:00Z")];
    const threads = groupThreads(list);
    expect(threads.map((t) => t.root.id)).toEqual(["a", "x"]);
    expect(threads[0]!.children.map((t) => t.id)).toEqual(["b", "c"]);
    expect(threads[0]!.latest).toBe("2026-12-05T03:00:00Z");
  });

  it("a follow-up whose parent is not loaded starts its own thread", () => {
    expect(groupThreads([task("b", "2026-12-05T02:00:00Z", "gone")]).map((t) => t.root.id)).toEqual(["b"]);
  });
});

describe("chatHeads", () => {
  it("gives each chat once: its newest turn under the first turn's name, newest chat first", () => {
    const heads = chatHeads([
      fixture({ id: "a", title: "Chat A", createdAt: "2026-12-06T08:00:00Z", updatedAt: "2026-12-06T08:00:00Z" }),
      fixture({ id: "a2", title: "follow", status: "failed", continueTaskId: "a", createdAt: "2026-12-06T09:00:00Z", updatedAt: "2026-12-06T09:00:00Z" }),
      fixture({ id: "b", title: "Chat B", status: "succeeded", createdAt: "2026-12-06T07:00:00Z", updatedAt: "2026-12-06T07:00:00Z" }),
    ]);
    expect(heads.map((t) => [t.id, t.title, t.status])).toEqual([["a2", "Chat A", "failed"], ["b", "Chat B", "succeeded"]]);
  });
});
