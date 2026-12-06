import { describe, expect, it, vi } from "vitest";
import type { AgentInfo } from "@superskill/protocol";
import { filterSlash, jarvisCommands, slashQuery, type SlashContext, type SlashItem } from "./slashItems";

const agent = (id: AgentInfo["id"], available = true): AgentInfo => ({ id, name: id, available, supportsApprovals: true, supportsResume: true, isDefault: false });
const skill = (name: string, description = ""): SlashItem => ({ type: "agent", name, description, kind: "skill", source: "user" });

describe("slash commands", () => {
  it("opens only while the first word after / is being typed", () => {
    expect(slashQuery("/")).toBe("");
    expect(slashQuery("/Gra")).toBe("gra");
    expect(slashQuery("/graphify src")).toBeNull();
    expect(slashQuery("hello /x")).toBeNull();
    expect(slashQuery("/a\nb")).toBeNull();
  });

  it("offers agent switches only for available agents", () => {
    const names = jarvisCommands([agent("codex"), agent("gemini", false)]).map((i) => i.name);
    expect(names).toContain("agent:codex");
    expect(names).not.toContain("agent:gemini");
    expect(names).toEqual(expect.arrayContaining(["new", "search", "ask", "plan", "build", "settings", "gestures", "clear"]));
  });

  it("ranks name prefix, then name substring, then description; Jarvis before the agent", () => {
    const items = [...jarvisCommands([]), skill("graphify", "knowledge graph"), skill("plan-review"), skill("writing-plans")];
    expect(filterSlash(items, "plan").map((i) => i.name).slice(0, 3)).toEqual(["plan", "plan-review", "writing-plans"]);
    expect(filterSlash(items, "knowledge").map((i) => i.name)).toEqual(["graphify"]);
    expect(filterSlash(items, "zzz")).toEqual([]);
  });

  it("runs a Jarvis command through the context", () => {
    const ctx: SlashContext = { navigate: vi.fn(), openSearch: vi.fn(), openApprovals: vi.fn(), setMode: vi.fn(), setAgent: vi.fn(), talk: vi.fn(), clear: vi.fn() };
    const byName = (n: string) => jarvisCommands([agent("codex")]).find((i) => i.name === n)!;
    for (const n of ["projects", "plan", "agent:codex"]) {
      const item = byName(n);
      if (item.type === "jarvis") item.run(ctx);
    }
    expect(ctx.navigate).toHaveBeenCalledWith("/projects");
    expect(ctx.setMode).toHaveBeenCalledWith("plan");
    expect(ctx.setAgent).toHaveBeenCalledWith("codex");
  });
});
