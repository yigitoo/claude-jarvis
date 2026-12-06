import { describe, expect, it } from "vitest";
import { task } from "../../../test/fixtures";
import { chatRoot } from "./useChatRoot";

describe("chatRoot", () => {
  it("walks follow-ups up to the first turn, and stops where the history runs out", () => {
    const a = task({ id: "a", title: "Chat name", continueTaskId: null });
    const b = task({ id: "b", title: "second", continueTaskId: "a" });
    const c = task({ id: "c", title: "third", continueTaskId: "b" });
    const known = new Map([a, b].map((t) => [t.id, t]));
    expect(chatRoot(c, (id) => known.get(id)).id).toBe("a");
    expect(chatRoot(c, (id) => (id === "b" ? b : undefined)).id).toBe("b");
    expect(chatRoot(a, () => undefined)).toBe(a);
  });
});
