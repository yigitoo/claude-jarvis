import type { TtsRequest, TtsStatus } from "@superskill/protocol";
import type { Config } from "../../config/schema.js";
import { ttsUnavailable } from "./errors.js";
import type { SpeechSynth } from "./types.js";

export type TtsConfig = Config["speech"]["tts"];

const BROWSER_DETAIL = 'speech.tts.provider is "browser": the app speaks with the Web Speech API (speechSynthesis).';
const OFF_DETAIL = 'speech.tts.provider is "off": no speech out.';
const KOKORO_HINT = 'Set speech.tts.provider to "kokoro-mlx" in config.json to let the daemon speak with Kokoro (Apple Silicon).';

/**
 * Facade for the routes and the CLI: applies the configured provider, voice and speed, and
 * reports which languages the daemon speaks so the app can pick speechSynthesis for the rest.
 */
export class TtsService {
  constructor(
    private readonly config: () => TtsConfig,
    private readonly kokoro: SpeechSynth,
  ) {}

  async status(): Promise<TtsStatus> {
    const cfg = this.config();
    const base = { provider: cfg.provider, voice: cfg.voice, speed: cfg.speed };
    if (cfg.provider !== "kokoro-mlx") {
      return { ...base, ready: false, engine: null, state: "disabled", languages: [], voices: [], detail: cfg.provider === "off" ? OFF_DETAIL : BROWSER_DETAIL, ...(cfg.provider === "browser" ? { hint: KOKORO_HINT } : {}) };
    }
    const s = await this.kokoro.status();
    return {
      ...base,
      ready: s.available,
      engine: s.available ? this.kokoro.id : null,
      state: s.state,
      languages: [...s.languages],
      voices: [...s.voices],
      detail: s.detail,
      ...(s.hint ? { hint: s.hint } : {}),
    };
  }

  /** WAV bytes for one request (the app sends one sentence at a time). */
  async synthesize(req: TtsRequest, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    const cfg = this.config();
    if (cfg.provider !== "kokoro-mlx") throw ttsUnavailable(cfg.provider === "off" ? OFF_DETAIL : `${BROWSER_DETAIL} ${KOKORO_HINT}`);
    return this.kokoro.synthesize(req.text, { voice: req.voice ?? cfg.voice, speed: req.speed ?? cfg.speed, lang: req.lang, signal });
  }

  async dispose(): Promise<void> {
    await this.kokoro.dispose();
  }
}
