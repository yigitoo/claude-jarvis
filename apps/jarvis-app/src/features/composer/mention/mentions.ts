/**
 * "@" mentions of project files and folders, as in Claude: typed in the composer, picked from a
 * list, sent as plain "@path" text the agent reads, and drawn as chips in the sent message.
 */

/** The "@query" being typed just before the caret, or null. "@" must start the text or follow a space. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]*)$/.exec(before);
  if (!m) return null;
  return { start: before.length - m[2]!.length - 1, query: m[2]! };
}

/** Replaces the "@query" at start..caret with "@path " and says where the caret goes. */
export function insertMention(text: string, start: number, caret: number, path: string): { text: string; caret: number } {
  const inserted = `@${path} `;
  const after = text.slice(caret).replace(/^\s+/, "");
  return { text: text.slice(0, start) + inserted + after, caret: start + inserted.length };
}

/** Files, then every folder they sit in ("src/app/"), each once. Folders end in "/". */
export function mentionCandidates(paths: readonly string[]): string[] {
  const dirs = new Set<string>();
  for (const p of paths) {
    let i = p.indexOf("/");
    while (i > 0) {
      dirs.add(p.slice(0, i + 1));
      i = p.indexOf("/", i + 1);
    }
  }
  return [...dirs, ...paths];
}

export type MentionPart = { type: "text"; text: string } | { type: "mention"; path: string };

/**
 * A sent message split into text and "@path" mentions. A mention has a dot or a slash in it, so
 * "@yigit" or an e-mail stays text.
 */
export function splitMentions(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  const re = /(^|\s)@([\w.\-/]*[\w/])/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const path = m[2]!;
    if (!/[./]/.test(path)) continue;
    const at = m.index + m[1]!.length;
    if (at > last) parts.push({ type: "text", text: text.slice(last, at) });
    parts.push({ type: "mention", path });
    last = at + 1 + path.length;
  }
  if (last < text.length) parts.push({ type: "text", text: text.slice(last) });
  return parts;
}
