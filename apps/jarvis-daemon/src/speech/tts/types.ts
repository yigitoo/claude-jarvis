/** Options for one synthesis request (defaults already applied by the TTS service). */
export interface SynthesizeOptions {
  voice: string;
  /** 1 = normal speed. */
  speed: number;
  /** BCP-47 language of the text; the voice's own language when omitted. */
  lang?: string;
  signal?: AbortSignal;
}

export interface SynthStatus {
  /** A synthesis request would be served (maybe after a warm-up). */
  available: boolean;
  /** stopped | starting | ready | failed (the child), or disabled / unavailable. */
  state: string;
  detail: string;
  /** What to install or run when not available. */
  hint?: string;
  /** BCP-47 tags this engine speaks. */
  languages: readonly string[];
  voices: readonly string[];
}

/** One text-to-speech backend, parallel to SpeechEngine. Owns its resources until dispose(). */
export interface SpeechSynth {
  readonly id: "kokoro-mlx" | "ema";
  status(): Promise<SynthStatus>;
  /** WAV bytes for `text`. Throws a ServiceError (tts_language_unsupported, tts_unavailable, tts_failed). */
  synthesize(text: string, options: SynthesizeOptions): Promise<Uint8Array<ArrayBuffer>>;
  dispose(): Promise<void>;
}
