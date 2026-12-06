import type { SpeechStatus } from "@superskill/protocol";
import type { SpeechError } from "./speechErrors";

/**
 * One interface over the ways this app can turn speech into text:
 * - "daemon": record 16 kHz PCM here (pcmCapture.ts) and have the user's own computer
 *   transcribe it locally (POST /v1/speech/transcriptions). Works offline and in the desktop
 *   webview, where the Web Speech API may not exist.
 * - "web-speech": the browser's recognizer (recognition.ts). Some browsers send the audio to
 *   their vendor's cloud. The fallback.
 */
export type SpeechEngineId = "daemon" | "web-speech";

export interface SpeechHandlers {
  /** The mic is open and audio is being taken. */
  onListening(): void;
  /** Provisional words (engines that stream); never final. */
  onPartial(text: string): void;
  /** A committed phrase. */
  onFinal(text: string): void;
  /** Recording ended; the text is on its way (engines that transcribe after release). */
  onTranscribing(): void;
  onError(error: SpeechError): void;
  /** The session is over (after any final text or error). Called exactly once. */
  onEnd(): void;
}

export interface SpeechSession {
  /** Finish: keep what was said. */
  stop(): void;
  /** Cancel: drop it. */
  abort(): void;
}

export interface SpeechStartOptions {
  /**
   * May a pause end the turn by itself? Asked on every check, so hold-to-talk can say no while
   * the button is held. Default: yes. (The browser's recognizer always ends on silence.)
   */
  autoEnd?: () => boolean;
}

export interface SpeechEngine {
  readonly id: SpeechEngineId;
  start(lang: string, handlers: SpeechHandlers, options?: SpeechStartOptions): SpeechSession;
}

export interface EngineAvailability {
  /** GET /v1/speech/status, or undefined while unknown (loading, unreachable, older daemon). */
  status: SpeechStatus | undefined;
  /** This page can capture PCM (getUserMedia + AudioWorklet). */
  capture: boolean;
  /** The browser has the Web Speech API. */
  webSpeech: boolean;
}

/** Prefer local transcription on the computer when it is ready; else the browser's; else none. */
export function selectEngine({ status, capture, webSpeech }: EngineAvailability): SpeechEngineId | null {
  if (status?.ready && capture) return "daemon";
  if (webSpeech) return "web-speech";
  return null;
}

/** Calls `end` at most once (sessions can finish from several paths). */
export function once(end: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    end();
  };
}
