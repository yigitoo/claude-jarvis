import { describe, expect, it } from "vitest";
import type { Task } from "@superskill/protocol";
import { applyRecentsView, DEFAULT_RECENTS_VIEW, readView } from "./recentsView";
import type { Thread } from "./threads";

const now = Date.parse("2026-12-06T12:00:00");
const th = (id: string, ws: string, created: string, latest: string): Thread => ({ root: { id, workspaceId: ws, createdAt: created } as Task, children: [], latest });
const threads = [
  th("a", "w1", "2026-12-06T09:00:00", "2026-12-06T10:00:00"),
  th("b", "w2", "2026-12-05T09:00:00", "2026-12-06T11:00:00"),
  th("c", "w1", "2026-11-01T09:00:00", "2026-11-02T09:00:00"),
];
const opts = { now, workspaceId: "w1", workspaces: [{ id: "w1", name: "Jarvis" }, { id: "w2", name: "Site" }] };
const ids = (v: Partial<typeof DEFAULT_RECENTS_VIEW>) => applyRecentsView(threads, { ...DEFAULT_RECENTS_VIEW, ...v }, opts).map((g) => [g.title, g.threads.map((t) => t.root.id)]);

describe("applyRecentsView", () => {
  it("shows every project's chats by last activity by default", () => {
    expect(ids({})).toEqual([[null, ["b", "a", "c"]]]);
  });
  it("filters to the current project and to recent activity", () => {
    expect(ids({ project: "current" })).toEqual([[null, ["a", "c"]]]);
    expect(ids({ since: "week" })).toEqual([[null, ["b", "a"]]]);
  });
  it("sorts by creation", () => {
    expect(ids({ sortBy: "created" })).toEqual([[null, ["a", "b", "c"]]]);
  });
  it("groups by project and by date", () => {
    expect(ids({ groupBy: "project" })).toEqual([["Site", ["b"]], ["Jarvis", ["a", "c"]]]);
    expect(ids({ groupBy: "date" })).toEqual([["Today", ["b", "a"]], ["Older", ["c"]]]);
    // Project groups carry the project, so its chats can be deleted at once; date groups don't.
    expect(applyRecentsView(threads, { ...DEFAULT_RECENTS_VIEW, groupBy: "project" }, opts).map((g) => g.workspaceId)).toEqual(["w2", "w1"]);
    expect(applyRecentsView(threads, { ...DEFAULT_RECENTS_VIEW, groupBy: "date" }, opts).every((g) => g.workspaceId === undefined)).toBe(true);
  });
  it("reads a stored view, dropping unknown values", () => {
    expect(readView({ project: "current", since: "year", groupBy: 3 })).toEqual({ ...DEFAULT_RECENTS_VIEW, project: "current" });
    expect(readView(null)).toEqual(DEFAULT_RECENTS_VIEW);
  });
});
