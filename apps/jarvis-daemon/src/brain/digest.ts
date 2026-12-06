import type { Task } from "@superskill/protocol";
import type { WorkspaceConfig } from "../config/schema.js";
import { truncate, slugify } from "../util/text.js";
import type { BrainStore } from "./brain-store.js";
import { parsePage } from "./markdown.js";

const DIGEST_HEADING_RE = /^##\s+Digest\s*$/im;
const NEXT_H2_RE = /^##\s+/m;
const PROMPT_QUOTE_CHARS = 600;
const DATE_LENGTH = "YYYY-MM-DD".length;

/** The agent's own `## Digest` section (per skills/jarvis-mode/SKILL.md), if present. */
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
      body: `# ${ws.name}\n\nWorkspace: \`${ws.host ? `${ws.host}:` : ""}${ws.path}\``,
      meta: { workspace: ws.id },
    });
  }
  return slug;
}

const NOTHING = /^(yok|none|n\/a|nothing|hiçbiri|-|—|\(none[^)]*\))\.?(\s|$)/i;

/** A `## Digest` that says nothing happened: every item is "Yok", "None" and the like. */
export function isEmptyDigest(digest: string | null): boolean {
  if (!digest) return false;
  const items = digest
    .split("\n")
    .map((l) => l.replace(/^\s*[-*]\s*(\*\*[^*]+\*\*:?|[^:]{1,40}:)?\s*/, "").trim())
    .filter(Boolean);
  return items.length > 0 && items.every((t) => NOTHING.test(t));
}

const RECENT_RE = /^##\s+Recent work\s*$/im;
const RECENT_MAX = 15;
const LINE_CHARS = 160;
const chatMark = (chatId: string) => `<!-- chat:${chatId} -->`;

/** A point that only says nothing was done: "Yok.", "No action taken", "Mesaj belirsizdi". */
const IDLE = /(hiçbir (işlem|şey)|işlem yap(ıl)?madı|yapılmadı|anlaşılamadı|belirsiz|tanınmadı|netleştirme|nothing (was )?(done|changed)|no (action|changes)|bekleniyor|tekrar söyleyecek|waiting for)/i;

/** The first thing a digest says: a decision, a file, a follow-up, without its label or bold. */
function firstPoint(digest: string): string | null {
  for (const raw of digest.split("\n")) {
    const t = raw
      .replace(/^\s*[-*]\s*/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^[^:`]{1,40}:\s*/, "")
      .trim();
    if (!t || NOTHING.test(t) || IDLE.test(t)) continue;
    return t;
  }
  return null;
}

/** One line for a chat in its project's "Recent work": date, title and what came of it. */
export function chatLine(title: string, date: string, digest: string | null, filesTouched: readonly string[], chatId: string): string {
  const point = digest ? firstPoint(digest) : null;
  const what = point ?? (filesTouched.length ? `${filesTouched.length} file${filesTouched.length === 1 ? "" : "s"} changed` : null);
  const text = truncate(`${title.replace(/\s+/g, " ").trim()}${what ? `: ${what}` : ""}`, LINE_CHARS);
  return `- ${date} · ${text} ${chatMark(chatId)}`;
}

/** The body with this chat's line put first under "## Recent work" (made if missing), at most 15. */
export function upsertRecentWork(body: string, chatId: string, line: string | null): string {
  const mark = chatMark(chatId);
  const m = RECENT_RE.exec(body);
  const head = m ? body.slice(0, m.index).trimEnd() : body.trimEnd();
  const after = m ? body.slice(m.index + m[0].length) : "";
  const next = NEXT_H2_RE.exec(after);
  const section = next ? after.slice(0, next.index) : after;
  const tail = next ? after.slice(next.index).trim() : "";
  const lines = section.split("\n").filter((l) => l.trim().startsWith("- ") && !l.includes(mark));
  const kept = (line ? [line, ...lines] : lines).slice(0, RECENT_MAX);
  if (!kept.length) return [head, tail].filter(Boolean).join("\n\n");
  return [head, `## Recent work\n\n${kept.join("\n")}`, tail].filter(Boolean).join("\n\n");
}

/**
 * What a chat leaves in memory: one line in its project's living page under "## Recent work"
 * (each turn rewrites the chat's line), and nothing for a chat where nothing was decided,
 * changed or left to do ("open WhatsApp", "what time is it"). No page per chat: memory stays a
 * handful of tidy pages (me/, projects/, people/, topics/) that the agents keep up to date.
 * Returns the project page's slug, or null when nothing was written.
 */
export function writeTaskDigest(brain: BrainStore, task: Task, ws: WorkspaceConfig, filesTouched: readonly string[], chatId: string = task.id): string | null {
  const own = extractDigestSection(task.result);
  if (filesTouched.length === 0 && (!own || isEmptyDigest(own) || !firstPoint(own))) return null;
  const project = ensureProjectPage(brain, ws);
  const page = brain.get(project);
  if (!page) return null;
  const { body, meta } = parsePage(page.markdown);
  const line = chatLine(task.title, task.createdAt.slice(0, DATE_LENGTH), own, filesTouched, chatId);
  const { title, type, updated: _u, ...rest } = meta;
  brain.put(project, { title: title ?? ws.name, type: type ?? "project", body: upsertRecentWork(body, chatId, line), meta: rest });
  return project;
}

/**
 * Folds the old one-page-per-chat notes (type task-digest) into their projects' "Recent work"
 * and moves the pages to the brain's .archive folder. Pages the user kept (pinned) stay.
 * Returns how many pages left memory.
 */
export function consolidateChatNotes(brain: BrainStore): number {
  let moved = 0;
  for (const p of brain.list()) {
    if (p.type !== "task-digest" || p.pinned) continue;
    const detail = brain.get(p.slug);
    if (!detail) continue;
    const { body, meta } = parsePage(detail.markdown);
    const digest = extractDigestSection(body);
    const files = /^##\s+Files touched/im.test(body) ? [...body.matchAll(/^- `([^`]+)`/gm)].map((x) => x[1]!) : [];
    const project = meta.workspace ? projectSlug(meta.workspace) : null;
    if (project && brain.exists(project) && (files.length || (digest && firstPoint(digest)))) {
      const pp = brain.get(project)!;
      const parsed = parsePage(pp.markdown);
      const date = /^tasks\/(\d{4}-\d{2}-\d{2})/.exec(p.slug)?.[1] ?? p.updatedAt.slice(0, DATE_LENGTH);
      const line = chatLine(p.title, date, digest, files, meta.task ?? p.slug);
      const { title, type, updated: _u, ...rest } = parsed.meta;
      // Older chats go below newer ones already there.
      const merged = upsertRecentWork(parsed.body.replace(/^Task digests and decisions link here \(see backlinks\)\.\s*$/m, "").replace(/\n{3,}/g, "\n\n"), meta.task ?? p.slug, null);
      const withLine = insertByDate(merged, line);
      brain.put(project, { title: title ?? project, type: type ?? "project", body: withLine, meta: rest });
    }
    if (brain.archive(p.slug)) moved++;
  }
  return moved;
}

/** Puts a "- YYYY-MM-DD · ..." line among the Recent work lines, newest first. */
function insertByDate(body: string, line: string): string {
  const m = RECENT_RE.exec(body);
  if (!m) return upsertRecentWork(body, "", line);
  const after = body.slice(m.index + m[0].length);
  const next = NEXT_H2_RE.exec(after);
  const section = next ? after.slice(0, next.index) : after;
  const lines = section.split("\n").filter((l) => l.trim().startsWith("- "));
  const date = line.slice(2, 12);
  const at = lines.findIndex((l) => l.slice(2, 12) < date);
  const all = at < 0 ? [...lines, line] : [...lines.slice(0, at), line, ...lines.slice(at)];
  const rebuilt = `## Recent work\n\n${all.slice(0, RECENT_MAX).join("\n")}`;
  const tail = next ? after.slice(next.index).trim() : "";
  return [body.slice(0, m.index).trimEnd(), rebuilt, tail].filter(Boolean).join("\n\n");
}

/** Takes a chat's line out of every project page (the chat was deleted). */
export function forgetChatLines(brain: BrainStore, chatId: string): void {
  const mark = chatMark(chatId);
  for (const p of brain.list()) {
    if (p.type !== "project") continue;
    const d = brain.get(p.slug);
    if (!d || !d.markdown.includes(mark)) continue;
    const { body, meta } = parsePage(d.markdown);
    const { title, type, updated: _u, ...rest } = meta;
    brain.put(p.slug, { title: title ?? p.title, type: type ?? "project", body: upsertRecentWork(body, chatId, null), meta: rest });
  }
}
