import { describe, expect, it } from "vitest";
import type { Task, TaskDetail } from "@superskill/protocol";
import { chatMarkdown } from "./chatMarkdown";

const turn = (over: Partial<Task>): TaskDetail => ({ task: { title: "Tests", prompt: "Run the tests", status: "succeeded", result: "All 12 passed.", error: null, ...over } as Task, events: [] });

describe("chatMarkdown", () => {
  it("writes every turn, oldest first, under the chat's title", () => {
    const md = chatMarkdown([turn({}), turn({ prompt: "And lint?", result: "Clean." })]);
    expect(md).toBe("# Tests\n\n## You\n\nRun the tests\n\n## Jarvis\n\nAll 12 passed.\n\n## You\n\nAnd lint?\n\n## Jarvis\n\nClean.\n");
  });
  it("says why a turn has no answer", () => {
    expect(chatMarkdown([turn({ status: "failed", result: null, error: "Agent crashed" })])).toContain("_failed: Agent crashed_");
  });
});
