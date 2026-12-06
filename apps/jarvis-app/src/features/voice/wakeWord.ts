import { normalizeSpoken } from "../../shared/lib/text";

/**
 * Common recognizer spellings of "Jarvis" in English and Turkish (after normalization: no
 * diacritics, so "Çarvis" is "carvis" and "Jarvıs" is "jarvis").
 */
export const WAKE_WORDS = [
  "jarvis",
  "jarvisi",
  "jarviz",
  "jarves",
  "jarbis",
  "javis",
  "jervis",
  "carvis",
  "carviz",
  "cervis",
  "harvis",
  "garvis",
  "charvis",
  "sarvis",
] as const;
/** What people say before the name: "hey Jarvis", "tamam Jarvis", "ey Jarvis, ...". */
const LEADING_FILLERS = new Set(["hey", "hi", "ok", "okay", "hay", "ey", "hej", "tamam", "selam", "merhaba", "alo", "evet", "peki", "ya", "so", "yo"]);
/** At most this many filler words before the name; further in, the name is being talked about. */
const MAX_FILLERS = 2;

/** How many words the name took at `i` ("jarvis" = 1, a split "jar vis" = 2), or 0. */
function wakeAt(words: string[], i: number): number {
  const one = normalizeSpoken(words[i] ?? "").replace(/\s+/g, "");
  if (!one) return 0;
  if ((WAKE_WORDS as readonly string[]).includes(one)) return 1;
  const two = one + normalizeSpoken(words[i + 1] ?? "").replace(/\s+/g, "");
  return (WAKE_WORDS as readonly string[]).includes(two) ? 2 : 0;
}

/**
 * If the utterance starts with the wake word (after up to two fillers), return the command after
 * it ("" when the user only said the name). Returns null when it isn't addressed to Jarvis.
 * The command is returned in its original spelling (diacritics kept) for the task prompt.
 */
export function parseWakeCommand(transcript: string): string | null {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i <= MAX_FILLERS && i < words.length; i++) {
    const taken = wakeAt(words, i);
    if (taken) {
      return words
        .slice(i + taken)
        .join(" ")
        .replace(/^[\s,.:;!?-]+/, "")
        .trim();
    }
    if (!LEADING_FILLERS.has(normalizeSpoken(words[i]!))) return null;
  }
  return null;
}
