import { normalizeSpoken } from "../../shared/lib/text";

/** Common recognizer spellings of "Jarvis" in English and Turkish (after normalization). */
export const WAKE_WORDS = ["jarvis", "carvis", "cervis", "jarvisi", "jarves", "jervis", "harvis"] as const;
const LEADING_FILLERS = new Set(["hey", "hi", "ok", "okay", "hey", "hay"]);

/**
 * If the utterance starts with the wake word, return the command after it ("" when the
 * user only said the name). Returns null when it isn't addressed to Jarvis.
 * The command is returned in its original spelling (diacritics kept) for the task prompt.
 */
export function parseWakeCommand(transcript: string): string | null {
  const words = transcript.trim().split(/\s+/);
  let i = 0;
  if (words[0] && LEADING_FILLERS.has(normalizeSpoken(words[0]))) i = 1;
  const first = words[i];
  if (!first) return null;
  const wake = normalizeSpoken(first).replace(/\s+/g, "");
  if (!WAKE_WORDS.some((w) => wake === w)) return null;
  return words
    .slice(i + 1)
    .join(" ")
    .replace(/^[\s,.:;!-]+/, "")
    .trim();
}
