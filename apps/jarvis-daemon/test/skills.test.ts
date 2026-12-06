import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { expandSlashCommand, frontMatter, geminiCommand, listSkills } from "../src/agents/skills.js";
import { tmpDir } from "./helpers.js";

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

describe("agent skills", () => {
  it("reads front matter, folded descriptions included", () => {
    expect(frontMatter("---\nname: graphify\ndescription: >\n  Turns code\n  into a graph\n---\nbody")).toEqual({ name: "graphify", description: "Turns code into a graph" });
    expect(frontMatter('---\ndescription: "Quoted: yes"\n---')).toEqual({ description: "Quoted: yes" });
    expect(frontMatter("no front matter")).toEqual({});
  });

  it("lists Claude Code skills and commands, project first, following symlinks", () => {
    const home = tmpDir().dir;
    const ws = tmpDir().dir;
    write(join(home, ".claude/skills/graphify/SKILL.md"), "---\nname: graphify\ndescription: Knowledge graph\n---\n");
    write(join(home, "elsewhere/animate/SKILL.md"), "---\nname: animate\ndescription: Build an animation\n---\n");
    symlinkSync(join(home, "elsewhere/animate"), join(home, ".claude/skills/animate"));
    write(join(home, ".claude/commands/apply.md"), "# Apply to a job\n\nDo it for $ARGUMENTS");
    write(join(home, ".claude/commands/git/ship.md"), "---\ndescription: Ship it\n---\nShip");
    write(join(ws, ".claude/skills/graphify/SKILL.md"), "---\nname: graphify\ndescription: Project graph\n---\n");

    const skills = listSkills("claude-code", ws, home);
    expect(skills.map((s) => [s.name, s.kind, s.source, s.description])).toEqual([
      ["animate", "skill", "user", "Build an animation"],
      ["apply", "command", "user", "Apply to a job"],
      ["git:ship", "command", "user", "Ship it"],
      ["graphify", "skill", "project", "Project graph"],
    ]);
  });

  it("reads Codex's built-in skills and Gemini's TOML commands", () => {
    const home = tmpDir().dir;
    write(join(home, ".codex/skills/.system/plan/SKILL.md"), "---\nname: plan\ndescription: Make a plan\n---\n");
    write(join(home, ".gemini/commands/review.toml"), 'description = "Review code"\nprompt = """\nReview {{args}} carefully\n"""\n');
    expect(listSkills("codex", null, home).map((s) => s.name)).toEqual(["plan"]);
    const gemini = listSkills("gemini", null, home);
    expect(gemini).toMatchObject([{ name: "review", kind: "command", description: "Review code" }]);
    expect(geminiCommand('prompt = "One line"').prompt).toBe("One line");
  });

  it("expands /name for agents that don't run slash commands themselves", () => {
    const home = tmpDir().dir;
    write(join(home, ".gemini/commands/review.toml"), 'description = "Review"\nprompt = """\nReview {{args}} carefully\n"""\n');
    write(join(home, ".gemini/skills/deploy/SKILL.md"), "---\nname: deploy\ndescription: Deploy\n---\n");
    write(join(home, ".gemini/commands/notes.toml"), 'prompt = "Summarize the notes"');
    const skills = listSkills("gemini", null, home);
    expect(expandSlashCommand("/review src/app.ts", skills)).toBe("Review src/app.ts carefully");
    expect(expandSlashCommand("/notes today", skills)).toBe("Summarize the notes\n\ntoday");
    expect(expandSlashCommand("/deploy to staging", skills)).toMatch(/^Use the "deploy" skill: read .*SKILL\.md first and follow its instructions\.\n\nto staging$/);
    expect(expandSlashCommand("/unknown thing", skills)).toBe("/unknown thing");
    expect(expandSlashCommand("not a command", skills)).toBe("not a command");
  });
});
