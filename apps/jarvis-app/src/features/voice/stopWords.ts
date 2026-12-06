import { normalizeSpoken } from "../../shared/lib/text";
import { isCancelCommand } from "./conversation/cancelCommand";

/** Things people say to make a voice assistant stop talking, in Turkish and English (normalized). */
const STOP_PHRASES = [
  "sus",
  "sussana",
  "susar misin",
  "dur",
  "durdur",
  "yeter",
  "kes",
  "kes sesini",
  "tamam",
  "tamam sus",
  "tamam yeter",
  "sessiz",
  "sessiz ol",
  "stop",
  "shut up",
  "be quiet",
  "quiet",
  "enough",
  "cancel",
  "thats enough",
  "that's enough",
].map(normalizeSpoken);

const FILLERS = new Set(["jarvis", "please", "lutfen", "hey", "artik", "ya", "ok", "okay"]);

/** Longer utterances are not a stop command (they are more likely Jarvis's own voice echoed back). */
const MAX_WORDS = 4;

/**
 * True when the utterance asks Jarvis to stop talking: "sus", "Jarvis dur", "okay, stop", "shut up
 * please". A stop word inside a longer sentence does not count, so Jarvis reading "stop the
 * server" aloud does not silence itself through the microphone.
 */
export function isStopCommand(text: string): boolean {
  // "görevi durdur", "stop the task": stop the work, not the voice (see cancelCommand).
  if (isCancelCommand(text)) return false;
  const words = normalizeSpoken(text)
    .split(" ")
    .filter((w) => w && !FILLERS.has(w));
  if (words.length === 0 || words.length > MAX_WORDS) return false;
  const joined = words.join(" ");
  return STOP_PHRASES.some((p) => joined === p || joined.startsWith(`${p} `) || joined.endsWith(` ${p}`));
}
