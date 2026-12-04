import { dispatchVoice, onVoiceStop } from "./voiceMode";

const MAX_SPOKEN_CHARS = 2000;
const SPEECH_RATE = 1.02;

/** The utterance being spoken; a cancelled one's late "end" must not end its successor. */
let current: SpeechSynthesisUtterance | null = null;

/** Speak text with the system voice that best matches the language. Shows the replying pill. */
export function speak(text: string, lang: string): void {
  if (typeof speechSynthesis === "undefined" || !text) return;
  const u = new SpeechSynthesisUtterance(text.slice(0, MAX_SPOKEN_CHARS));
  current = u;
  speechSynthesis.cancel();
  u.lang = lang;
  const voices = speechSynthesis.getVoices();
  const base = lang.split("-")[0] ?? lang;
  const voice = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(base));
  if (voice) u.voice = voice;
  u.rate = SPEECH_RATE;
  const offStop = onVoiceStop(stopSpeaking);
  const finish = () => {
    offStop();
    if (current !== u) return;
    current = null;
    dispatchVoice({ type: "speak-end" });
  };
  u.onend = finish;
  u.onerror = finish;
  dispatchVoice({ type: "speak-start" });
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
