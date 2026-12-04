import type { SpeechEngineStatus } from "@superskill/protocol";
import { LOOPBACK_HOST, SPEECH_INFERENCE_TIMEOUT_MS, SPEECH_VAD_MIN_SPEECH_MS, SPEECH_VAD_THRESHOLD } from "../constants.js";
import { ServiceError, errorMessage } from "../errors.js";
import { binaryMissing, INSTALL_HINT, modelMissing, speechFailed } from "./errors.js";
import { LoopbackSidecar } from "./sidecar.js";
import type { EngineTranscript, SpeechEngine, TranscribeOptions } from "./types.js";

export interface WhisperServerOptions {
  /** Resolved on every start, so installing whisper.cpp needs no daemon restart. */
  binary: () => string | null;
  /** Selected model id and its verified path (null when not downloaded or not verified). */
  model: () => { id: string; path: string | null };
  /** Verified Silero VAD model path; null runs without --vad. */
  vadModel: () => string | null;
  idleMs: () => number;
  env?: NodeJS.ProcessEnv;
  readyTimeoutMs?: number;
  backoffMinMs?: number;
  backoffMaxMs?: number;
}

const HEALTH_PATH = "/health";
const INFERENCE_PATH = "/inference";

/** whisper-server reports full names ("english"); map the common ones when probabilities are off. */
const LANGUAGE_CODES: Record<string, string> = { english: "en", turkish: "tr", german: "de", french: "fr", spanish: "es", italian: "it", portuguese: "pt", dutch: "nl", russian: "ru", arabic: "ar", chinese: "zh", japanese: "ja", korean: "ko" };

interface InferenceJson {
  text?: string;
  language?: string;
  language_probabilities?: Record<string, number>;
  error?: string;
}

function languageOf(json: InferenceJson, requested: string | undefined): string | null {
  const probs = Object.entries(json.language_probabilities ?? {});
  if (probs.length) return probs.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];
  const name = json.language?.toLowerCase();
  if (name && name !== "unknown") return name.length <= 3 ? name : (LANGUAGE_CODES[name] ?? name);
  return requested && requested !== "auto" ? requested : null;
}

/** whisper-server arguments: loopback only, the model, and Silero VAD when available. */
export function whisperServerArgs(port: number, modelPath: string, vadModelPath: string | null): string[] {
  const vad = vadModelPath
    ? ["--vad", "--vad-model", vadModelPath, "--vad-threshold", String(SPEECH_VAD_THRESHOLD), "--vad-min-speech-duration-ms", String(SPEECH_VAD_MIN_SPEECH_MS)]
    : [];
  return ["--host", LOOPBACK_HOST, "--port", String(port), "-m", modelPath, ...vad];
}

/**
 * Owns a single whisper.cpp `whisper-server` child through a LoopbackSidecar: spawned lazily on
 * the first request, kept warm, stopped after `idleMs` without requests, restarted with
 * exponential backoff after a crash. It listens on 127.0.0.1 on a free port and is never exposed.
 */
export class WhisperServerEngine implements SpeechEngine {
  readonly id = "whisper-server" as const;
  private readonly sidecar: LoopbackSidecar;

  constructor(private readonly o: WhisperServerOptions) {
    this.sidecar = new LoopbackSidecar({
      name: "whisper-server",
      healthPath: HEALTH_PATH,
      idleMs: o.idleMs,
      startError: speechFailed,
      readyTimeoutMs: o.readyTimeoutMs,
      backoffMinMs: o.backoffMinMs,
      backoffMaxMs: o.backoffMaxMs,
      launch: () => {
        const binary = o.binary();
        if (!binary) throw binaryMissing();
        const model = o.model();
        if (!model.path) throw modelMissing(model.id);
        const modelPath = model.path;
        return { bin: binary, args: (port) => whisperServerArgs(port, modelPath, o.vadModel()), env: o.env };
      },
    });
  }

  /** Child pid while running (tests and diagnostics). */
  get pid(): number | null {
    return this.sidecar.pid;
  }

  async status(): Promise<SpeechEngineStatus> {
    const binary = this.o.binary();
    const model = this.o.model();
    const available = binary !== null && model.path !== null;
    const detail = !binary ? INSTALL_HINT : !model.path ? modelMissing(model.id).message : (this.sidecar.lastError ?? `${binary} with ${model.id}`);
    return { id: this.id, available, state: this.sidecar.state, detail };
  }

  async transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript> {
    try {
      return await this.sidecar.use(async (base) => {
        const form = new FormData();
        form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
        form.append("response_format", "verbose_json");
        form.append("temperature", "0");
        if (options.language) form.append("language", options.language);
        if (options.prompt) form.append("prompt", options.prompt);
        const signals = [AbortSignal.timeout(SPEECH_INFERENCE_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
        const res = await fetch(base + INFERENCE_PATH, { method: "POST", body: form, signal: AbortSignal.any(signals) });
        const raw = await res.text();
        if (!res.ok) throw speechFailed(`whisper-server answered HTTP ${res.status}: ${raw.slice(0, 200)}`);
        const json = JSON.parse(raw) as InferenceJson;
        if (json.error) throw speechFailed(`whisper-server: ${json.error}`);
        return { text: (json.text ?? "").trim(), language: languageOf(json, options.language) };
      });
    } catch (err) {
      if (err instanceof ServiceError) throw err;
      throw speechFailed(`whisper-server request failed: ${errorMessage(err)}${this.sidecar.tailText()}`);
    }
  }

  async dispose(): Promise<void> {
    await this.sidecar.stop();
  }
}
