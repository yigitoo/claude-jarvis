import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SpeechEngineStatus } from "@superskill/protocol";
import { ERROR_TAIL_LINES, SPEECH_INFERENCE_TIMEOUT_MS } from "../../constants.js";
import { errorMessage } from "../../errors.js";
import { downloadHint, PARAKEET_INSTALL_HINT, speechFailed } from "../errors.js";
import { runProcess } from "../process.js";
import { EngineUnavailableError, type EngineTranscript, type SpeechEngine, type TranscribeOptions } from "../types.js";
import { parseWav } from "../wav.js";

/** transcribe.cpp reads only 16 kHz WAV and does not resample (examples/common/wav.h). */
export const TRANSCRIBE_CPP_SAMPLE_RATE = 16_000;

export interface ParakeetModel {
  id: string;
  /** Verified GGUF path; null when not downloaded or not verified. */
  path: string | null;
  /** Languages the weights transcribe (parakeet-unified-en: ["en"]). */
  languages: readonly string[];
}

export interface ParakeetEngineOptions {
  /** speech.provider is "parakeet". */
  enabled: () => boolean;
  /** Resolved per request, so installing transcribe.cpp needs no daemon restart. */
  binary: () => string | null;
  model: () => ParakeetModel;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

/** Primary language subtag ("en-US" -> "en"); null for "auto" or no hint. */
export function primaryLanguage(language: string | undefined): string | null {
  if (!language || language === "auto") return null;
  return language.split("-")[0]!.toLowerCase();
}

/**
 * Whether these weights can take a request in `language`. A language-specific model never
 * takes "auto": it cannot tell Turkish from English, so detection stays with Whisper.
 */
export function supportsLanguage(languages: readonly string[], language: string | undefined): boolean {
  const lang = primaryLanguage(language);
  return lang !== null && languages.includes(lang);
}

/** transcribe-cli argv: quiet, the model, the language hint, plain text written to `outPath`. */
export function transcribeCliArgs(modelPath: string, language: string, wavPath: string, outPath: string): string[] {
  return ["-q", "-m", modelPath, "-l", language, "--timestamps", "none", "-o", outPath, wavPath];
}

export interface TranscribeCliOutput {
  /** Status word after `run: ` ("ok", "sample rate mismatch", ...), or null when absent. */
  status: string | null;
  /** Text after `text: `; "(empty)" is the CLI's marker for no speech. Null when absent. */
  text: string | null;
}

/**
 * Parses transcribe-cli's single-file stdout. Shape from examples/cli/main.cpp (run_file) and
 * examples/cli/asr.cpp (run_asr_file) in anomalyco/transcribe.cpp: `run: <status>` then
 * `text: <transcript>` (or `text: (empty)`), plus `audio:`/`model:` header lines and timings.
 */
export function parseTranscribeCliOutput(stdout: string): TranscribeCliOutput {
  let status: string | null = null;
  let text: string | null = null;
  for (const line of stdout.split(/\r?\n/)) {
    if (status === null && line.startsWith("run: ")) status = line.slice("run: ".length).trim();
    else if (text === null && line.startsWith("text: ")) {
      const t = line.slice("text: ".length).trim();
      text = t === "(empty)" ? "" : t;
    }
  }
  return { status, text };
}

const tail = (s: string): string => {
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean).slice(-ERROR_TAIL_LINES);
  return lines.length ? ` (${lines.join(" | ")})` : "";
};

/**
 * Opt-in provider: NVIDIA Parakeet (parakeet-unified-en-0.6b GGUF) through transcribe.cpp's
 * `transcribe-cli`. transcribe.cpp has no HTTP server mode, so each request runs the CLI once
 * on a private temp WAV, with a timeout; requests run one at a time. Anything it cannot take
 * (off, binary or model missing, a language other than the model's, not 16 kHz) raises
 * EngineUnavailableError so the router falls back to whisper-server.
 */
export class ParakeetEngine implements SpeechEngine {
  readonly id = "parakeet" as const;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: ParakeetEngineOptions) {}

  /** The binary and model path, or why this engine cannot run. */
  private resolve(): { binary: string; model: ParakeetModel & { path: string } } | string {
    if (!this.o.enabled()) return 'disabled (set speech.provider to "parakeet")';
    const binary = this.o.binary();
    if (!binary) return `transcribe-cli not found. ${PARAKEET_INSTALL_HINT}`;
    const model = this.o.model();
    if (!model.path) return `Model ${model.id} is not downloaded and verified. ${downloadHint(model.id)}`;
    return { binary, model: { ...model, path: model.path } };
  }

  async status(): Promise<SpeechEngineStatus> {
    const r = this.resolve();
    if (typeof r === "string") return { id: this.id, available: false, state: this.o.enabled() ? "unavailable" : "disabled", detail: `Parakeet ${r}` };
    const langs = r.model.languages.join(", ");
    return { id: this.id, available: true, state: "ready", detail: `${r.binary} with ${r.model.id} (${langs} only; other languages and "auto" go to whisper-server)` };
  }

  async transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript> {
    const r = this.resolve();
    if (typeof r === "string") throw new EngineUnavailableError(`Parakeet ${r}`);
    if (!supportsLanguage(r.model.languages, options.language)) {
      throw new EngineUnavailableError(`Parakeet ${r.model.id} transcribes ${r.model.languages.join(", ")} only; language ${options.language ?? "auto"} goes to whisper-server`);
    }
    const { sampleRate } = parseWav(wav);
    if (sampleRate !== TRANSCRIBE_CPP_SAMPLE_RATE) throw new EngineUnavailableError(`Parakeet needs 16 kHz WAV (got ${sampleRate} Hz)`);
    const language = primaryLanguage(options.language)!;
    const run = this.queue.then(() => this.run(r.binary, r.model.path, language, wav, options.signal));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async run(binary: string, modelPath: string, language: string, wav: Uint8Array, signal?: AbortSignal): Promise<EngineTranscript> {
    // mkdtemp creates the folder 0700: the audio is readable only by this user.
    const dir = mkdtempSync(join(tmpdir(), "jarvis-parakeet-"));
    try {
      const wavPath = join(dir, "audio.wav");
      const outPath = join(dir, "transcript.txt");
      writeFileSync(wavPath, wav);
      const timeoutMs = this.o.timeoutMs ?? SPEECH_INFERENCE_TIMEOUT_MS;
      let res;
      try {
        res = await runProcess(binary, transcribeCliArgs(modelPath, language, wavPath, outPath), { timeoutMs, signal, env: this.o.env });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new EngineUnavailableError(`Parakeet transcribe-cli not found at ${binary}`);
        throw speechFailed(`transcribe-cli failed: ${errorMessage(err)}`);
      }
      const parsed = parseTranscribeCliOutput(res.stdout);
      if (res.timedOut) throw speechFailed(`transcribe-cli timed out after ${Math.round(timeoutMs / 1000)} s`);
      if (res.code !== 0) {
        const why = parsed.status ? `run: ${parsed.status}` : `exited with ${res.signal ?? `code ${res.code}`}`;
        throw speechFailed(`transcribe-cli ${why}${tail(res.stderr)}`);
      }
      let text = parsed.text;
      try {
        text = readFileSync(outPath, "utf8").trim();
      } catch {
        // No -o file (older CLI): keep the stdout `text:` line.
      }
      if (text === null) throw speechFailed("transcribe-cli printed no transcript");
      return { text, language };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async dispose(): Promise<void> {
    // One short-lived child per request; nothing stays running.
  }
}
