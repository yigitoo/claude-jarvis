import { createStore } from "../../../shared/lib/createStore";
import { splitSpeechSentences, type TtsRequest, type TtsStatus } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { getSettings, type Settings } from "../../settings/store";
import { echoGuard } from "../echoGuard";
import { dispatchVoice, onVoiceStop, type VoiceEvent } from "../voiceMode";
import { playWav } from "./audioOut";
import { cancelBrowserSpeech, speakSentence, type BrowserSpeechOptions } from "./browserSpeech";
import { setOutputMeter } from "./outputMeter";
import { playSentences } from "./queue";
import { chooseReplyRoute, isDaemonDown, textLanguage, type ReplyRoute } from "./route";

export interface SpeakerDeps {
  settings(): Pick<Settings, "speakReplies" | "browserVoices" | "kokoroVoice" | "speechRate">;
  ttsStatus(): Promise<TtsStatus | null>;
  synthesize(req: TtsRequest, signal: AbortSignal): Promise<ArrayBuffer>;
  playWav(bytes: ArrayBuffer, signal: AbortSignal): Promise<void>;
  speakSentence(text: string, options: BrowserSpeechOptions, signal: AbortSignal): Promise<void>;
  cancelBrowserSpeech(): void;
  dispatch(e: VoiceEvent): void;
  /** Jarvis starts saying `text` (null: it stopped), for the echo guard (../echoGuard.ts). */
  onPlayback?(text: string | null): void;
}

export interface Speaker {
  /**
   * Speaks a reply sentence by sentence; resolves when it is over (finished or cancelled).
   * `explicit`: the user asked for this reading ("Read aloud"), so "Speak replies: Off" uses the
   * browser voice instead of staying silent.
   */
  speak(text: string, lang: string, options?: { explicit?: boolean }): Promise<ReplyRoute>;
  /** Barge-in: drop the queue and stop the audio now. */
  cancel(): void;
  readonly speaking: boolean;
}

/**
 * Jarvis's voice. Chooses Kokoro or speechSynthesis per reply (route.ts), runs the sentence
 * queue (queue.ts) and keeps the pill on "replying" while it talks. A new reply or the user
 * talking again cancels the one playing.
 */
/** What is being said right now, sentence by sentence: the HUD's captions follow it. */
export const spokenNow = createStore<{ sentences: readonly string[]; index: number } | null>(null);

export function createSpeaker(deps: SpeakerDeps): Speaker {
  let active: AbortController | null = null;

  const cancel = () => {
    const ctrl = active;
    if (!ctrl) return;
    active = null;
    ctrl.abort();
    deps.cancelBrowserSpeech();
    setOutputMeter(null);
    // The finally below skips its cleanup once active moved on: clear the caption here.
    spokenNow.set(null);
    deps.onPlayback?.(null);
    deps.dispatch({ type: "speak-end" });
  };

  async function speak(text: string, asked: string, options: { explicit?: boolean } = {}): Promise<ReplyRoute> {
    cancel();
    // Speak the language the reply is written in (a Turkish answer gets the Turkish voice).
    const lang = textLanguage(text, asked);
    const settings = deps.settings();
    const s = settings.speakReplies === "off" && options.explicit ? { ...settings, speakReplies: "browser" as const } : settings;
    const sentences = splitSpeechSentences(text);
    if (s.speakReplies === "off" || sentences.length === 0) return "off";
    const ctrl = new AbortController();
    active = ctrl;
    // Synchronously, before any await: the pill goes from thinking to replying, not to done.
    deps.dispatch({ type: "speak-start" });
    // Before any audio: listeners must treat what follows on the mic as Jarvis's own voice.
    deps.onPlayback?.(text);
    const browser: BrowserSpeechOptions = { lang, voiceUri: s.browserVoices[lang.split("-")[0]!.toLowerCase()] ?? null, rate: s.speechRate };
    let route: ReplyRoute = "browser";
    try {
      const status = s.speakReplies === "kokoro" ? await deps.ttsStatus().catch(() => null) : null;
      route = chooseReplyRoute(s.speakReplies, status, lang);
      if (ctrl.signal.aborted) return route;
      await playSentences(
        sentences,
        {
          fetchAudio: (sentence, signal) => deps.synthesize({ text: sentence, lang, speed: s.speechRate, ...(s.kokoroVoice ? { voice: s.kokoroVoice } : {}) }, signal),
          playAudio: deps.playWav,
          speakFallback: (sentence, signal) => deps.speakSentence(sentence, browser, signal),
          isDaemonDown,
          onSentence: (index) => spokenNow.set({ sentences, index }),
        },
        ctrl.signal,
        route === "kokoro",
      );
    } finally {
      if (active === ctrl) {
        active = null;
        setOutputMeter(null);
        spokenNow.set(null);
        deps.onPlayback?.(null);
        deps.dispatch({ type: "speak-end" });
      }
    }
    return route;
  }

  return {
    speak,
    cancel,
    get speaking() {
      return active !== null;
    },
  };
}

/** Status is cheap but not free: reuse it for a little while across replies. */
const STATUS_TTL_MS = 20_000;
let cachedStatus: { at: number; value: TtsStatus | null } | null = null;

async function cachedTtsStatus(): Promise<TtsStatus | null> {
  if (cachedStatus && Date.now() - cachedStatus.at < STATUS_TTL_MS) return cachedStatus.value;
  // An older daemon without the route, or an unreachable one, means: speak in the browser.
  const value = await api.ttsStatus().catch(() => null);
  cachedStatus = { at: Date.now(), value };
  return value;
}

/** The app's one speaker. */
export const speaker = createSpeaker({
  settings: getSettings,
  ttsStatus: cachedTtsStatus,
  synthesize: (req, signal) => api.synthesize(req, signal),
  playWav,
  speakSentence,
  cancelBrowserSpeech,
  dispatch: dispatchVoice,
  onPlayback: (text) => (text === null ? echoGuard.playbackEnded() : echoGuard.playbackStarted(text)),
});

// Tapping the pill while Jarvis talks silences it.
onVoiceStop(() => speaker.cancel());
