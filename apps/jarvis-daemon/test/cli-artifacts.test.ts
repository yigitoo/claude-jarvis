import { describe, expect, it } from "vitest";
import type { Artifact } from "@superskill/protocol";
import { describeArtifact, parseArtifactListArgs } from "../src/cli/commands/artifacts.js";
import { UsageError } from "../src/cli/io.js";

const a: Artifact = { id: "art_1", taskId: null, workspaceId: null, title: "Weekly report", kind: "markdown", version: 2, createdAt: "2026-12-06T08:00:00Z", updatedAt: "2026-12-06T09:00:00Z", placement: "panel", pinned: true };

describe("jarvis artifacts", () => {
  it("parses --limit and refuses the rest", () => {
    expect(parseArtifactListArgs([])).toEqual({ limit: 20 });
    expect(parseArtifactListArgs(["--limit", "5"])).toEqual({ limit: 5 });
    expect(() => parseArtifactListArgs(["--limit", "0"])).toThrow(UsageError);
    expect(() => parseArtifactListArgs(["--nope"])).toThrow(UsageError);
  });

  it("prints a report as text, a table as a table, and points pages at the app", () => {
    expect(describeArtifact(a, "# Hi\nthere", "/x/v2.md")).toEqual(["Weekly report", "markdown · v2 · art_1 · pinned", "", "# Hi", "there"]);
    const t = describeArtifact({ ...a, kind: "table", pinned: false }, { columns: ["name", "n"], rows: [["a", 1], ["bb", null]] }, "/x");
    expect(t.slice(3)).toEqual(["name  n", "a     1", "bb"]);
    expect(describeArtifact({ ...a, kind: "html" }, null, "/x/v2.html").at(-1)).toContain("/x/v2.html");
  });
});
