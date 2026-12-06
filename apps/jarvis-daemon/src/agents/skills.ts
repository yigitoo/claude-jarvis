import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, relative, sep } from "node:path";
import type { AgentId, AgentSkill, AgentSkillKind } from "@superskill/protocol";

/**
 * The skills and slash commands an agent already has, read live from its own folders. Nothing
 * is copied: what the agent sees on disk is what "/" offers in Jarvis, so the two never drift.
 */

/** A listed skill plus where it lives (the daemon needs the file; the app never sees paths). */
export interface SkillEntry extends AgentSkill {
  path: string;
}

interface Folder {
  dir: string;
  kind: AgentSkillKind;
  source: "user" | "project";
}

const MAX_ENTRIES = 600;
const MAX_DESCRIPTION = 300;
const HEAD_BYTES = 8 * 1024;
const MAX_COMMAND_BYTES = 64 * 1024;
const MAX_DEPTH = 3;

/** Where each agent keeps them, project folders first so a project's own one wins a name clash. */
export function skillFolders(agent: AgentId, workspacePath: string | null, home = homedir()): Folder[] {
  const user = (dir: string, kind: AgentSkillKind): Folder => ({ dir: join(home, dir), kind, source: "user" });
  const proj = (dir: string, kind: AgentSkillKind): Folder[] => (workspacePath ? [{ dir: join(workspacePath, dir), kind, source: "project" }] : []);
  switch (agent) {
    case "claude-code":
      return [...proj(".claude/skills", "skill"), ...proj(".claude/commands", "command"), user(".claude/skills", "skill"), user(".claude/commands", "command")];
    case "codex":
      return [
        ...proj(".codex/skills", "skill"),
        ...proj(".agents/skills", "skill"),
        user(".codex/skills", "skill"),
        user(".agents/skills", "skill"),
        user(".codex/prompts", "command"),
      ];
    case "gemini":
      return [
        ...proj(".gemini/skills", "skill"),
        ...proj(".agents/skills", "skill"),
        ...proj(".gemini/commands", "command"),
        user(".gemini/skills", "skill"),
        user(".agents/skills", "skill"),
        user(".gemini/commands", "command"),
      ];
    case "opencode":
      return [
        ...proj(".opencode/skill", "skill"),
        ...proj(".opencode/skills", "skill"),
        ...proj(".opencode/command", "command"),
        ...proj(".opencode/commands", "command"),
        user(".config/opencode/skill", "skill"),
        user(".config/opencode/skills", "skill"),
        // OpenCode also loads Claude-style skills.
        user(".claude/skills", "skill"),
        user(".agents/skills", "skill"),
        user(".config/opencode/command", "command"),
        user(".config/opencode/commands", "command"),
      ];
  }
}

const isDir = (p: string) => {
  try {
    return statSync(p).isDirectory(); // follows symlinks: skill folders are often links
  } catch {
    return false;
  }
};

function readHead(path: string, bytes = HEAD_BYTES): string {
  let fd: number | null = null;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(bytes);
    const n = readSync(fd, buf, 0, bytes, 0);
    return buf.subarray(0, n).toString("utf8");
  } catch {
    return "";
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** The YAML front matter's flat keys (name, description), including folded `>` / `|` blocks. */
export function frontMatter(text: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const out: Record<string, string> = {};
  const lines = m[1]!.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[i]!);
    if (!kv) continue;
    let value = kv[2]!.trim();
    if (/^[>|][-+]?$/.test(value) || value === "") {
      const block: string[] = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1]!)) block.push(lines[++i]!.trim());
      value = block.join(" ");
    }
    out[kv[1]!] = value.replace(/^(["'])([\s\S]*)\1$/, "$2");
  }
  return out;
}

/** The body after the front matter. */
export const stripFrontMatter = (text: string): string => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");

/** Gemini's TOML command: `description = "..."` and `prompt = """..."""` (or a one-line string). */
export function geminiCommand(text: string): { description: string; prompt: string } {
  const description = /^description\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(text)?.[1] ?? "";
  const prompt = /^prompt\s*=\s*"""([\s\S]*?)"""/m.exec(text)?.[1] ?? /^prompt\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(text)?.[1] ?? "";
  return { description, prompt: prompt.replace(/^\r?\n/, "") };
}

/** The first plain line of a body, for commands without a description. */
function firstLine(body: string): string {
  return (
    body
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*/, "").trim())
      .find((l) => l.length > 0) ?? ""
  );
}

const shorten = (s: string) => (s.length > MAX_DESCRIPTION ? `${s.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…` : s);
const safeName = (s: string) => s.replace(/[^\w:.-]+/g, "-").replace(/^-+|-+$/g, "");

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir).filter((n) => !n.startsWith(".") || n === ".system");
  } catch {
    return [];
  }
}

/** Skill folders: <dir>/<name>/SKILL.md (Codex keeps its built-ins one level down in .system). */
function readSkills(f: Folder, out: SkillEntry[]): void {
  for (const n of listDir(f.dir)) {
    const p = join(f.dir, n);
    if (n === ".system") {
      readSkills({ ...f, dir: p }, out);
      continue;
    }
    const file = join(p, "SKILL.md");
    if (!isDir(p)) continue;
    const head = readHead(file);
    if (!head) continue;
    const fm = frontMatter(head);
    const name = safeName(fm.name || n);
    if (name) out.push({ name, description: shorten(fm.description ?? firstLine(stripFrontMatter(head))), kind: "skill", source: f.source, path: file });
  }
}

/** Command files, nested folders become "folder:name" as in Claude Code and Gemini CLI. */
function readCommands(f: Folder, out: SkillEntry[], dir = f.dir, depth = 0): void {
  if (depth > MAX_DEPTH) return;
  for (const n of listDir(dir)) {
    const p = join(dir, n);
    if (isDir(p)) {
      readCommands(f, out, p, depth + 1);
      continue;
    }
    const ext = extname(n);
    if (ext !== ".md" && ext !== ".toml") continue;
    const head = readHead(p);
    if (!head) continue;
    const rel = relative(f.dir, p).slice(0, -ext.length).split(sep).join(":");
    const name = safeName(rel);
    const description = ext === ".toml" ? geminiCommand(head).description || firstLine(geminiCommand(head).prompt) : (frontMatter(head).description ?? firstLine(stripFrontMatter(head)));
    if (name) out.push({ name, description: shorten(description), kind: "command", source: f.source, path: p });
  }
}

/** Every skill and command the agent would offer, deduplicated by name (first folder wins). */
export function listSkills(agent: AgentId, workspacePath: string | null, home = homedir()): SkillEntry[] {
  const all: SkillEntry[] = [];
  for (const f of skillFolders(agent, workspacePath, home)) {
    if (!isDir(f.dir)) continue;
    if (f.kind === "skill") readSkills(f, all);
    else readCommands(f, all);
    if (all.length > MAX_ENTRIES * 2) break;
  }
  const seen = new Set<string>();
  return all
    .filter((s) => (seen.has(s.name) ? false : (seen.add(s.name), true)))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, MAX_ENTRIES);
}

/** Agents that run "/name" from the prompt themselves (Claude Code through the Agent SDK). */
export const NATIVE_SLASH: ReadonlySet<AgentId> = new Set(["claude-code"]);

const SLASH = /^\/([\w:.-]+)(?:[ \t]+([\s\S]*))?$/;

/**
 * For agents that don't read slash commands from a prompt (their CLIs run headless), turn
 * "/name args" into what the agent's own interactive UI would send: a command file's text with
 * its arguments filled in, or an instruction to use the skill. Anything else is left alone.
 */
export function expandSlashCommand(prompt: string, skills: readonly SkillEntry[]): string {
  const m = SLASH.exec(prompt.trim());
  if (!m) return prompt;
  const entry = skills.find((s) => s.name === m[1]);
  if (!entry) return prompt;
  const args = (m[2] ?? "").trim();
  if (entry.kind === "skill") {
    return `Use the "${entry.name}" skill: read ${entry.path} first and follow its instructions.${args ? `\n\n${args}` : ""}`;
  }
  const raw = readHead(entry.path, MAX_COMMAND_BYTES);
  const body = (extname(entry.path) === ".toml" ? geminiCommand(raw).prompt : stripFrontMatter(raw)).trim();
  if (!body) return prompt;
  const placeholder = /\$ARGUMENTS|\{\{args\}\}/;
  if (placeholder.test(body)) return body.replace(/\$ARGUMENTS|\{\{args\}\}/g, args);
  return args ? `${body}\n\n${args}` : body;
}
