import { truncate } from "../util/text.js";
import type { BrainStore } from "./brain-store.js";

export interface BrainContextOptions {
  pages: number;
  chars: number;
}

/**
 * Relevant brain pages for a new task, bounded in size, formatted for the system prompt.
 * Empty string when nothing relevant exists.
 */
export function brainContext(brain: BrainStore, query: string, opts: BrainContextOptions): string {
  if (opts.pages === 0 || opts.chars === 0) return "";
  const hits = brain.related(query, opts.pages);
  if (hits.length === 0) return "";
  const header = "Relevant notes from the Jarvis brain (may be stale; verify before relying on them):";
  const separator = "\n\n";
  let budget = opts.chars - header.length - separator.length;
  const parts: string[] = [];
  for (const h of hits) {
    if (budget <= 0) break;
    const chunk = truncate(`### ${h.page.title} ([[${h.page.slug}]])\n${h.body.trim()}`, budget);
    parts.push(chunk);
    budget -= chunk.length + separator.length;
  }
  return `${header}${separator}${parts.join(separator)}`;
}
