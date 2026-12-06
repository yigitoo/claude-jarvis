import { describe, expect, it } from "vitest";
import { task } from "../../test/fixtures";
import { dateHeadline, groupToday, stateLine } from "./today";

const NOW = Date.parse("2026-12-04T15:00:00");
const iso = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe("groupToday", () => {
  it("never calls a task that waits for approval running", () => {
    const tasks = [task({ id: "t1", status: "waiting_approval" }), task({ id: "t2", status: "running" })];
    const t = groupToday(tasks, 0, new Set(), NOW);
    expect(t.needsYou.map((x) => x.id)).toEqual(["t1"]);
    expect(t.working.map((x) => x.id)).toEqual(["t2"]);
    expect(stateLine(t)).toBe("1 needs you · 1 running");
  });

  it("leaves tasks whose request is already a card to the card", () => {
    const t = groupToday([task({ id: "t1", status: "waiting_approval" })], 2, new Set(["t1"]), NOW);
    expect(t.needsYou).toEqual([]);
    expect(t.needsCount).toBe(2);
    expect(stateLine(t)).toBe("2 need you");
  });

  it("counts only tasks finished today as done today", () => {
    const tasks = [task({ id: "a", status: "succeeded", updatedAt: iso(2) }), task({ id: "b", status: "failed", updatedAt: iso(40) })];
    const t = groupToday(tasks, 0, new Set(), NOW);
    expect(t.doneToday.map((x) => x.id)).toEqual(["a"]);
    expect(stateLine(t)).toBe("1 done today");
  });

  it("shows a chat once, as its newest turn under the chat's name, and leaves out a chat still working", () => {
    const tasks = [
      task({ id: "r", title: "Open apps", status: "succeeded", createdAt: iso(3), updatedAt: iso(3) }),
      task({ id: "f1", title: "takvim", status: "succeeded", continueTaskId: "r", createdAt: iso(2), updatedAt: iso(2) }),
      task({ id: "f2", title: "geri aç", status: "failed", continueTaskId: "f1", createdAt: iso(1), updatedAt: iso(1) }),
      task({ id: "x", title: "Busy chat", status: "succeeded", createdAt: iso(3), updatedAt: iso(3) }),
      task({ id: "x2", status: "running", continueTaskId: "x", createdAt: iso(1), updatedAt: iso(1) }),
    ];
    const t = groupToday(tasks, 0, new Set(), NOW);
    expect(t.doneToday.map((x) => [x.id, x.title, x.status])).toEqual([["f2", "Open apps", "failed"]]);
    expect(stateLine(t)).toBe("1 running · 1 done today");
  });

  it("says plainly when nothing is going on", () => {
    expect(stateLine(groupToday([], 0, new Set(), NOW))).toMatch(/^Nothing running/);
  });
});

describe("dateHeadline", () => {
  it("is the weekday and date", () => {
    expect(dateHeadline(NOW, "en-US")).toBe("Friday, Dec 4");
  });
});
