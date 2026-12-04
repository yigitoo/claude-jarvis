import { SPEECH_PROMPT_MAX_CHARS } from "../constants.js";

/** Names the daemon knows, used to bias Whisper's spelling of proper nouns. */
export interface VocabularySources {
  /** speech.vocabulary from config; listed first so user terms survive truncation. */
  terms: readonly string[];
  workspaces: readonly string[];
  projects: readonly string[];
  agents: readonly string[];
}

const ALWAYS = ["Jarvis"];
const SEPARATOR = ", ";

/** Deduplicated (case-insensitive), comma-separated term list, cut at a term boundary. */
export function buildVocabularyPrompt(s: VocabularySources, maxChars = SPEECH_PROMPT_MAX_CHARS): string {
  const seen = new Set<string>();
  const out: string[] = [];
  let length = 0;
  for (const raw of [...s.terms, ...ALWAYS, ...s.workspaces, ...s.projects, ...s.agents]) {
    const term = raw.replace(/\s+/g, " ").trim();
    const key = term.toLowerCase();
    if (!term || seen.has(key)) continue;
    const added = (out.length ? SEPARATOR.length : 0) + term.length;
    if (length + added > maxChars) break;
    seen.add(key);
    out.push(term);
    length += added;
  }
  return out.join(SEPARATOR);
}

/** Daemon vocabulary first, the caller's prompt last (Whisper weighs the end of the prompt most). */
export function composePrompt(vocabulary: string, requestPrompt: string | undefined): string | undefined {
  const parts = [vocabulary, requestPrompt?.trim()].filter((p): p is string => Boolean(p));
  return parts.length ? parts.join(". ") : undefined;
}
