/** Minimal Markdown page format: `---` frontmatter of `key: value` lines, then the body. */
export interface ParsedPage {
  meta: Record<string, string>;
  body: string;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const WIKILINK_RE = /\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g;
const META_KEY_RE = /^[A-Za-z][\w-]*$/;

export function parsePage(markdown: string): ParsedPage {
  const m = FRONTMATTER_RE.exec(markdown);
  if (!m) return { meta: {}, body: markdown };
  const meta: Record<string, string> = {};
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    if (META_KEY_RE.test(key)) meta[key] = unquote(line.slice(idx + 1).trim());
  }
  return { meta, body: markdown.slice(m[0].length) };
}

function unquote(v: string): string {
  return /^".*"$/.test(v) ? (JSON.parse(v) as string) : v;
}

/** Values are JSON-quoted when they contain anything YAML could misread. */
function quote(v: string): string {
  return /^[\w ./@+-]*$/.test(v) && v.trim() === v ? v : JSON.stringify(v);
}

export function serializePage(meta: Record<string, string>, body: string): string {
  const lines = Object.entries(meta)
    .filter(([k, v]) => META_KEY_RE.test(k) && v !== "")
    .map(([k, v]) => `${k}: ${quote(v.replace(/\r?\n/g, " "))}`);
  return `---\n${lines.join("\n")}\n---\n\n${body.trim()}\n`;
}

/** Distinct [[slug]] / [[slug|label]] / [[slug#heading]] targets. */
export function extractLinks(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(WIKILINK_RE)) out.add((m[1] ?? "").trim().toLowerCase());
  return [...out].filter(Boolean);
}

export function firstHeading(body: string): string | null {
  const m = /^#\s+(.+)$/m.exec(body);
  return m?.[1]?.trim() ?? null;
}
