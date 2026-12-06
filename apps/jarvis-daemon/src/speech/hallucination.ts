/**
 * Whisper-family models write text for audio that holds no speech: room noise, fan hum, the
 * speaker's own hiss after Jarvis talked, a press of the talk key with nothing said. The output is
 * a handful of stock phrases learned from subtitled video ("Altyazı M.K.", "Thanks for watching!"),
 * a bracketed tag ("[BLANK_AUDIO]", "(music)"), or the vocabulary prompt read back. Sent on, each
 * became a request Jarvis answered out loud, which the microphone could pick up again.
 */

/** Lower case, Turkish letters folded, accents and punctuation gone, single spaces. */
export function normalizeTranscript(text: string): string {
  return text
    .replace(/[ıİ]/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Stock phrases (normalized) that whisper emits on silence or noise, in English and Turkish. */
const SILENCE_PHRASES = new Set(
  [
    "you",
    "thank you",
    "thank you so much",
    "thanks for watching",
    "thank you for watching",
    "thanks for watching and see you next time",
    "please subscribe",
    "subtitles by the amara org community",
    "bye",
    "altyazi m k",
    "altyazi mk",
    "altyazi",
    "abone olmayi unutmayin",
    "izlediginiz icin tesekkur ederim",
    "izlediginiz icin tesekkurler",
    "bir sonraki videoda gorusmek uzere",
    "muzik",
    "music",
    "silence",
    "blank audio",
  ].map(normalizeTranscript),
);

/** Text that is only bracketed tags: "[BLANK_AUDIO]", "(music)", "*laughs*", "♪". */
const ONLY_TAGS = /^(\s*(\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫\s.…-]))+\s*$/u;

/**
 * True when `text` is what the model writes for no speech. `prompt` is the vocabulary prompt the
 * request was decoded with: two or more of its words read back with nothing else is not speech.
 */
export function isLikelyHallucination(text: string, prompt?: string): boolean {
  if (!text.trim()) return false;
  if (ONLY_TAGS.test(text)) return true;
  const said = normalizeTranscript(text);
  if (!said) return true;
  if (SILENCE_PHRASES.has(said)) return true;
  if (prompt && said.split(" ").length >= 2) {
    const vocabulary = ` ${normalizeTranscript(prompt)} `;
    if (vocabulary.includes(` ${said} `)) return true;
  }
  return false;
}
