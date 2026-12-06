import { normalizeSpoken } from "../../shared/lib/text";

/**
 * Half-duplex guard: Jarvis must not hear itself. While a reply plays through the speakers the
 * microphone picks it up, and a recognizer that keeps listening (the wake word, barge-in) turns it
 * into text: a "Tamam." in the reply silenced Jarvis mid-sentence, and a sentence that began with
 * its name started a new task from its own voice, which it then answered again.
 *
 * The speaker reports what it is saying; listeners ask whether a transcript is that reply coming
 * back. Echo cancellation in getUserMedia cannot help here: speechSynthesis and another window's
 * audio are not a reference signal it sees, and SpeechRecognition opens its own capture.
 */

/** After playback ends, the room and the OS output buffer still carry the voice for this long. */
export const ECHO_TAIL_MS = 500;
/** Recognizers deliver final text well after the audio (often 1-2 s): text this late may still be echo. */
export const ECHO_TEXT_WINDOW_MS = 4000;
/** A transcript is echo when at least this share of its words were in what Jarvis just said. */
export const ECHO_MATCH_RATIO = 0.6;

export interface EchoGuard {
  /** Jarvis started speaking `text` (the whole reply). */
  playbackStarted(text: string): void;
  /** Jarvis stopped speaking (finished or cancelled). */
  playbackEnded(): void;
  /** True while Jarvis's voice is playing, and for ECHO_TAIL_MS after it stops. */
  isPlaying(): boolean;
  /** True when `transcript` is most likely Jarvis's own voice picked up by the microphone. */
  isEcho(transcript: string): boolean;
}

const words = (text: string): string[] => normalizeSpoken(text).split(" ").filter(Boolean);

export function createEchoGuard(now: () => number = () => Date.now()): EchoGuard {
  let spoken = new Set<string>();
  let playing = false;
  let endedAt = Number.NEGATIVE_INFINITY;

  const within = (ms: number) => playing || now() - endedAt <= ms;

  return {
    playbackStarted(text) {
      // A new reply replaces the last one, but its words may still be echoing: keep both.
      spoken = within(ECHO_TEXT_WINDOW_MS) ? new Set([...spoken, ...words(text)]) : new Set(words(text));
      playing = true;
    },
    playbackEnded() {
      if (!playing) return;
      playing = false;
      endedAt = now();
    },
    isPlaying: () => within(ECHO_TAIL_MS),
    isEcho(transcript) {
      if (!within(ECHO_TEXT_WINDOW_MS)) return false;
      const heard = words(transcript);
      if (heard.length === 0) return false;
      const matched = heard.filter((w) => spoken.has(w)).length;
      return matched / heard.length >= ECHO_MATCH_RATIO;
    },
  };
}

/** The app's one guard, fed by tts/speaker.ts. */
export const echoGuard = createEchoGuard();
