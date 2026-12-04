import { TITLE_MAX_CHARS } from "../constants.js";

const ELLIPSIS = "...";

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - ELLIPSIS.length)) + ELLIPSIS;
}

/** Single line, collapsed whitespace, truncated. */
export function oneLine(s: string, max: number): string {
  return truncate(s.replace(/\s+/g, " ").trim(), max);
}

export function titleFromPrompt(prompt: string): string {
  const first = prompt.split(/\r?\n/).find((l) => l.trim().length > 0) ?? prompt;
  return oneLine(first, TITLE_MAX_CHARS) || "Untitled task";
}

const SLUG_DEFAULT_MAX = 48;

export function slugify(s: string, max = SLUG_DEFAULT_MAX): string {
  const slug = s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "untitled";
}

/** Last `n` non-trailing lines of `s`, joined on one line (for error messages). */
export function tailLines(s: string, n: number): string {
  return s.trim().split("\n").slice(-n).join(" | ");
}
