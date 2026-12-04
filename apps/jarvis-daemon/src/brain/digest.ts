import type { Task } from "@superskill/protocol";
import { BRAIN_DIGEST_RESULT_CHARS } from "../constants.js";
import type { WorkspaceConfig } from "../config/schema.js";
import { truncate, slugify } from "../util/text.js";
import type { BrainStore } from "./brain-store.js";

const DIGEST_HEADING_RE = /^##\s+Digest\s*$/im;
const NEXT_H2_RE = /^##\s+/m;
const PROMPT_QUOTE_CHARS = 600;
const DATE_LENGTH = "YYYY-MM-DD".length;

/** The agent's own `## Digest` section (per the superskill jarvis-mode playbook), if present. */
export function extractDigestSection(result: string | null): string | null {
  if (!result) return null;
  const m = DIGEST_HEADING_RE.exec(result);
  if (!m) return null;
  const rest = result.slice(m.index + m[0].length);
  const next = NEXT_H2_RE.exec(rest);
  const section = (next ? rest.slice(0, next.index) : rest).trim();
  return section || null;
}

export const projectSlug = (workspaceId: string): string => `projects/${slugify(workspaceId, 80)}`;

function ensureProjectPage(brain: BrainStore, ws: WorkspaceConfig): string {
  const slug = projectSlug(ws.id);
  if (!brain.exists(slug)) {
    brain.put(slug, {
      title: ws.name,
      type: "project",
      body: `# ${ws.name}\n\nWorkspace: \`${ws.path}\`\n\nTask digests and decisions link here (see backlinks).`,
      meta: { workspace: ws.id },
    });
  }
  return slug;
}

function uniqueSlug(brain: BrainStore, base: string): string {
  let slug = base;
  for (let i = 2; brain.exists(slug); i++) slug = `${base}-${i}`;
  return slug;
}

function digestBody(task: Task, project: string, filesTouched: readonly string[]): string {
  const own = extractDigestSection(task.result);
  const outcome = own ?? truncate(task.result ?? task.error ?? "(no result)", BRAIN_DIGEST_RESULT_CHARS);
  const files = filesTouched.length ? filesTouched.map((f) => `- \`${f}\``).join("\n") : "- (none recorded)";
  return [
    `# ${task.title}`,
    "",
    `Project: [[${project}]] | Agent: ${task.agent ?? "unknown"} | Mode: ${task.mode} | Status: ${task.status}`,
    "",
    "## Prompt",
    "",
    `> ${truncate(task.prompt, PROMPT_QUOTE_CHARS).replace(/\n/g, "\n> ")}`,
    "",
    own ? "## Digest" : "## Outcome",
    "",
    outcome,
    "",
    "## Files touched",
    "",
    files,
  ].join("\n");
}

/** Write `tasks/<date>-<slug>.md` for a finished task, linked to `projects/<workspace>`. Returns the slug. */
export function writeTaskDigest(brain: BrainStore, task: Task, ws: WorkspaceConfig, filesTouched: readonly string[]): string {
  const project = ensureProjectPage(brain, ws);
  const slug = uniqueSlug(brain, `tasks/${task.createdAt.slice(0, DATE_LENGTH)}-${slugify(task.title)}`);
  brain.put(slug, {
    title: task.title,
    type: "task-digest",
    body: digestBody(task, project, filesTouched),
    meta: { task: task.id, workspace: ws.id, agent: task.agent ?? "", status: task.status },
  });
  return slug;
}
