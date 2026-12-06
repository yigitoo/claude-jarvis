import { Marked } from "marked";
import DOMPurify from "dompurify";

const marked = new Marked({ gfm: true, breaks: false, async: false });

let hooked = false;
function ensureHooks() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      const href = node.getAttribute("href") ?? "";
      if (!href.startsWith("#")) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    }
  });
}

/** Turn [[slug]] / [[slug|label]] wikilinks into in-app brain links. */
export function wikilinks(md: string): string {
  return md.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_m, slug: string, label?: string) => {
    const s = slug.trim();
    return `[${(label ?? s).trim()}](#/brain/${encodeURIComponent(s)})`;
  });
}

/** Markdown -> sanitized HTML. Raw HTML in the source is sanitized, never trusted. */
export function renderMarkdown(md: string, opts: { wikilinks?: boolean } = {}): string {
  ensureHooks();
  const src = opts.wikilinks ? wikilinks(md) : md;
  const html = marked.parse(src) as string;
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button", "iframe", "object", "embed", "img"],
    FORBID_ATTR: ["style"],
  });
}

/** Plain text for speechSynthesis. */
export function markdownToSpeech(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/(\*\*|__|~~|\*|_)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The reply without its "## Digest" section (decisions, files touched, follow-ups for memory).
 * The section runs to the next heading of the same or a higher level, or to the end.
 */
export function stripDigest(md: string): string {
  const re = /(^|\n)(#{1,3})[ \t]*Digest[ \t]*\n[\s\S]*?(?=\n#{1,3}[ \t]|$)/i;
  if (!re.test(md)) return md;
  return md.replace(re, (_m, lead: string) => lead).replace(/\n{3,}(?=#)/g, "\n\n").trimEnd();
}
