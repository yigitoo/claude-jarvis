import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TTS_REQUEST_TIMEOUT_MS } from "../../constants.js";
import { ServiceError, errorMessage } from "../../errors.js";
import { LoopbackSidecar } from "../sidecar.js";
import { parseWav } from "../wav.js";
import { ttsFailed, ttsLanguageUnsupported, ttsUnavailable } from "./errors.js";
import type { SpeechSynth, SynthesizeOptions, SynthStatus } from "./types.js";

/** Languages EMA Lightning speaks. */
export const EMA_LANGUAGES = ["tr", "tr-TR"] as const;
export const EMA_VOICE = "tr_ema";
/** Where `jarvis setup` puts the venv. */
export const defaultEmaPython = (home = homedir()): string => join(home, ".jarvis", "tts-tr", "bin", "python");
export const EMA_INSTALL_HINT = `uv venv ~/.jarvis/tts-tr --python 3.12 && VIRTUAL_ENV=~/.jarvis/tts-tr uv pip install ema-lightning`;

/** The sidecar script, next to src/ in a checkout and next to dist/ in a build. */
export function emaServerScript(): string | null {
  for (const rel of ["../../../python/ema_server.py", "../python/ema_server.py"]) {
    const p = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(p)) return p;
  }
  return null;
}

export const isTurkish = (lang: string | undefined): boolean => !!lang && /^tr(-|$)/i.test(lang);

export interface EmaOptions {
  enabled: () => boolean;
  python: () => string;
  /** Semitones; negative lowers EMA's high voice toward Jarvis's English one. */
  pitch: () => number;
  idleMs: () => number;
  script?: () => string | null;
  requestTimeoutMs?: number;
}

/**
 * Turkish speech: EMA Lightning (8.6M params, CPU) through python/ema_server.py, a lazily spawned,
 * idle-stopped loopback sidecar like mlx-audio. The first start downloads the weights (~35 MB).
 */
export class EmaSynth implements SpeechSynth {
  readonly id = "ema" as const;
  private readonly sidecar: LoopbackSidecar;

  constructor(private readonly o: EmaOptions) {
    this.sidecar = new LoopbackSidecar({
      name: "ema_server",
      healthPath: "/",
      idleMs: o.idleMs,
      startError: ttsFailed,
      // First start may download the weights.
      readyTimeoutMs: 180_000,
      launch: () => {
        const script = (o.script ?? emaServerScript)();
        if (!script) throw ttsUnavailable("python/ema_server.py is missing from the daemon");
        return { bin: o.python(), args: (port) => [script, "--port", String(port), "--pitch", String(o.pitch())], env: { ...process.env, PYTHONUNBUFFERED: "1" } };
      },
    });
  }

  private unavailable(): string | null {
    if (!this.o.enabled()) return "Turkish voice is off (speech.tts.turkish.enabled)";
    if (!existsSync(this.o.python())) return `EMA Lightning is not installed (${this.o.python()} missing). ${EMA_INSTALL_HINT}`;
    if (!(this.o.script ?? emaServerScript)()) return "python/ema_server.py is missing from the daemon";
    return null;
  }

  async status(): Promise<SynthStatus> {
    const why = this.unavailable();
    if (why) return { available: false, state: this.o.enabled() ? "unavailable" : "disabled", detail: why, hint: EMA_INSTALL_HINT, languages: [], voices: [] };
    return { available: true, state: this.sidecar.state, detail: this.sidecar.lastError ?? `EMA Lightning via ${this.o.python()}`, languages: [...EMA_LANGUAGES], voices: [EMA_VOICE] };
  }

  async synthesize(text: string, options: SynthesizeOptions): Promise<Uint8Array<ArrayBuffer>> {
    if (!isTurkish(options.lang)) throw ttsLanguageUnsupported(options.lang ?? options.voice, [...EMA_LANGUAGES]);
    const why = this.unavailable();
    if (why) throw ttsUnavailable(why);
    const body = JSON.stringify({ input: text, speed: options.speed });
    try {
    return await this.sidecar.use(async (base) => {
      const signals = [AbortSignal.timeout(this.o.requestTimeoutMs ?? TTS_REQUEST_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
      const res = await fetch(`${base}/v1/audio/speech`, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.any(signals) });
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!res.ok) throw ttsFailed(`ema_server answered HTTP ${res.status}: ${new TextDecoder().decode(bytes.subarray(0, 300))}`);
      try {
        parseWav(bytes);
      } catch {
        throw ttsFailed("ema_server did not return a WAV file");
      }
      return bytes;
    });
    } catch (err) {
      // A refused connection or a timeout says why instead of "Internal error", as Kokoro does.
      if (err instanceof ServiceError) throw err;
      throw ttsFailed(`ema_server request failed: ${errorMessage(err)}${this.sidecar.tailText()}`);
    }
  }

  async dispose(): Promise<void> {
    await this.sidecar.stop();
  }
}
