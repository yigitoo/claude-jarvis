
const MAX_SPOKEN_CHARS = 2000;
const SPEECH_RATE = 1.02;

/** Speak text with the system voice that best matches the language. */
export function speak(text: string, lang: string): void {
  if (typeof speechSynthesis === "undefined" || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, MAX_SPOKEN_CHARS));
  u.lang = lang;
  const voices = speechSynthesis.getVoices();
  const base = lang.split("-")[0] ?? lang;
  const voice = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(base));
  if (voice) u.voice = voice;
  u.rate = SPEECH_RATE;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
