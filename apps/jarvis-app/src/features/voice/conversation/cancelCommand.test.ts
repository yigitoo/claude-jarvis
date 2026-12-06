import { describe, expect, it } from "vitest";
import { task } from "../../../test/fixtures";
import { isStopCommand } from "../stopWords";
import { cancelSaid, isCancelCommand, taskToCancel } from "./cancelCommand";

describe("spoken cancel", () => {
  it("hears a whole 'stop the task' sentence, and leaves the rest alone", () => {
    for (const s of ["görevi durdur", "Jarvis, iptal et", "işi durdur.", "stop the task", "cancel it"]) expect(isCancelCommand(s)).toBe(true);
    for (const s of ["durdur", "dur", "testi durdurma mantığını düzelt", "stop", "cancel the meeting"]) expect(isCancelCommand(s)).toBe(false);
  });

  it("is not taken as 'stop talking', which still works on its own", () => {
    expect(isStopCommand("görevi durdur")).toBe(false);
    expect(isStopCommand("stop the task")).toBe(false);
    expect(isStopCommand("durdur")).toBe(true);
    expect(isStopCommand("Jarvis stop")).toBe(true);
  });

  it("picks the newest live task and says what it stopped", () => {
    const tasks = [
      task({ id: "a", title: "Old", status: "running", createdAt: "2026-12-06T08:00:00Z" }),
      task({ id: "b", title: "New one.", status: "waiting_approval", createdAt: "2026-12-06T09:00:00Z" }),
      task({ id: "c", status: "succeeded", createdAt: "2026-12-06T10:00:00Z" }),
    ];
    const t = taskToCancel(tasks)!;
    expect(t.id).toBe("b");
    expect(cancelSaid(t, true)).toBe("Durdurdum: New one.");
    expect(cancelSaid(t, false, true)).toBe("I couldn't stop it: New one.");
    expect(cancelSaid(null, true)).toBe("Şu an çalışan bir görev yok.");
    expect(cancelSaid(t, false, "done")).toBe("It had already finished: New one.");
    expect(cancelSaid(null, true, "offline")).toBe("Bilgisayara şu an ulaşamıyorum.");
    expect(taskToCancel([tasks[2]!])).toBeNull();
    // A running one wins over a newer one still waiting in the queue.
    expect(taskToCancel([tasks[0]!, task({ id: "q", status: "queued", createdAt: "2026-12-06T11:00:00Z" })])!.id).toBe("a");
  });
});
