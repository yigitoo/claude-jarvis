import { hasSpeechSynthesis, listVoices, pickVoice } from "./browserVoices";

export interface BrowserSpeechOptions {
  lang: string;
  /** The user's chosen voice for this language (voiceURI); else the best available. */
  voiceUri?: string | null;
  rate: number;
}

/** speechSynthesis can drop "end" (Chrome, a cancelled queue): give up after a generous estimate. */
const BASE_MS = 2500;
const MS_PER_CHAR = 140;

/** Speaks one sentence with speechSynthesis; resolves when it ends, errors, or the signal aborts. */
export function speakSentence(text: string, { lang, voiceUri, rate }: BrowserSpeechOptions, signal: AbortSignal): Promise<void> {
  if (!hasSpeechSynthesis() || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voice = pickVoice(listVoices(), lang, voiceUri);
    if (voice) u.voice = voice;
    u.rate = rate;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(watchdog);
      signal.removeEventListener("abort", abort);
      u.onend = u.onerror = null;
      resolve();
    };
    const abort = () => {
      speechSynthesis.cancel();
      done();
    };
    u.onend = done;
    u.onerror = done;
    signal.addEventListener("abort", abort, { once: true });
    watchdog = setTimeout(done, BASE_MS + (MS_PER_CHAR * text.length) / Math.max(rate, 0.5));
    speechSynthesis.speak(u);
  });
}

export function cancelBrowserSpeech(): void {
  if (hasSpeechSynthesis()) speechSynthesis.cancel();
}
