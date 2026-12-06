import { describe, expect, it } from "vitest";
import type { BrainPage } from "@superskill/protocol";
import { memoryEditPrompt, memoryGroups } from "./memoryGroups";

const page = (slug: string, updatedAt: string): BrainPage => ({ slug, title: slug, updatedAt, excerpt: "" });

describe("memoryGroups", () => {
  it("sorts pages into You, Projects, People and Topics, profile first", () => {
    const g = memoryGroups([
      page("me/preferences", "2026-12-06T10:00:00Z"),
      page("me/profile", "2026-12-01T00:00:00Z"),
      page("projects/leash", "2026-12-05T00:00:00Z"),
      page("projects/ytu", "2026-12-06T00:00:00Z"),
      page("people/omer", "2026-12-06T00:00:00Z"),
      page("decisions/auth", "2026-12-06T00:00:00Z"),
    ]);
    expect(g.you.map((p) => p.slug)).toEqual(["me/profile", "me/preferences"]);
    expect(g.projects.map((p) => p.slug)).toEqual(["projects/ytu", "projects/leash"]);
    expect(g.people).toHaveLength(1);
    expect(g.topics.map((p) => p.slug)).toEqual(["decisions/auth"]);
  });

  it("asks for a memory-only change", () => {
    expect(memoryEditPrompt(" I prefer short answers ")).toMatch(/^Update my memory \(the Jarvis brain\), nothing else: I prefer short answers\n/);
  });
});
