import { describe, expect, it } from "vitest";
import { insertMention, mentionCandidates, mentionQuery, splitMentions } from "./mentions";

describe("mentions", () => {
  it("finds the @query before the caret", () => {
    expect(mentionQuery("look at @src/ap", 15)).toEqual({ start: 8, query: "src/ap" });
    expect(mentionQuery("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionQuery("mail me@x.com", 13)).toBeNull();
    expect(mentionQuery("@a.ts done", 10)).toBeNull();
  });

  it("puts the picked path in place of the query", () => {
    expect(insertMention("fix @ap please", 4, 7, "src/app.ts")).toEqual({ text: "fix @src/app.ts please", caret: 16 });
    expect(insertMention("@", 0, 1, "docs/")).toEqual({ text: "@docs/ ", caret: 7 });
  });

  it("offers folders before files", () => {
    expect(mentionCandidates(["a/b/c.ts", "a/d.ts", "e.md"])).toEqual(["a/", "a/b/", "a/b/c.ts", "a/d.ts", "e.md"]);
  });

  it("splits a message into text and mentions", () => {
    expect(splitMentions("fix @src/app.ts and @docs/ now")).toEqual([
      { type: "text", text: "fix " },
      { type: "mention", path: "src/app.ts" },
      { type: "text", text: " and " },
      { type: "mention", path: "docs/" },
      { type: "text", text: " now" },
    ]);
    expect(splitMentions("hi @yigit, mail a@b.com")).toEqual([{ type: "text", text: "hi @yigit, mail a@b.com" }]);
    expect(splitMentions("@README.md")).toEqual([{ type: "mention", path: "README.md" }]);
  });
});
