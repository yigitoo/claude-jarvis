import type { SpeechEngineId, SpeechEngineStatus } from "@superskill/protocol";

export interface TranscribeOptions {
  /** "auto" or a language code. */
  language?: string;
  /** Whisper prompt: vocabulary and context that biases spelling. */
  prompt?: string;
  signal?: AbortSignal;
}

/** What an engine returns; the service adds durationMs (from the WAV header) and the engine id. */
export interface EngineTranscript {
  text: string;
  language: string | null;
}

/** One speech-to-text backend. Implementations own their resources until dispose(). */
export interface SpeechEngine {
  readonly id: SpeechEngineId;
  status(): Promise<SpeechEngineStatus>;
  transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript>;
  dispose(): Promise<void>;
}

/**
 * The engine cannot serve this request but another one may (Hex busy, model not loaded,
 * not running). The router moves on to the next engine instead of failing the request.
 */
export class EngineUnavailableError extends Error {
  override name = "EngineUnavailableError";
}
