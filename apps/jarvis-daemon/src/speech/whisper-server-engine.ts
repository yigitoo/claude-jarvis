import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import type { SpeechEngineStatus } from "@superskill/protocol";
import {
  CHILD_KILL_GRACE_MS,
  ERROR_TAIL_LINES,
  LOOPBACK_HOST,
  SPEECH_INFERENCE_TIMEOUT_MS,
  SPEECH_READY_POLL_MS,
  SPEECH_READY_TIMEOUT_MS,
  SPEECH_RESTART_BACKOFF_MAX_MS,
  SPEECH_RESTART_BACKOFF_MIN_MS,
  SPEECH_VAD_MIN_SPEECH_MS,
  SPEECH_VAD_THRESHOLD,
  STDERR_TAIL_LINES,
} from "../constants.js";
import { ServiceError, errorMessage } from "../errors.js";
import { loopbackUrl } from "../util/url.js";
import { binaryMissing, INSTALL_HINT, modelMissing, speechFailed } from "./errors.js";
import type { EngineTranscript, SpeechEngine, TranscribeOptions } from "./types.js";

type State = "stopped" | "starting" | "ready" | "failed";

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

const HTTP_LOADING = 503;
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

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, LOOPBACK_HOST, () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** whisper-server arguments: loopback only, the model, and Silero VAD when available. */
export function whisperServerArgs(port: number, modelPath: string, vadModelPath: string | null): string[] {
  const vad = vadModelPath
    ? ["--vad", "--vad-model", vadModelPath, "--vad-threshold", String(SPEECH_VAD_THRESHOLD), "--vad-min-speech-duration-ms", String(SPEECH_VAD_MIN_SPEECH_MS)]
    : [];
  return ["--host", LOOPBACK_HOST, "--port", String(port), "-m", modelPath, ...vad];
}

/**
 * Owns a single whisper.cpp `whisper-server` child: spawned lazily on the first request,
 * kept warm, stopped after `idleMs` without requests, restarted with exponential backoff
 * after a crash. It listens on 127.0.0.1 on a free port and is never exposed.
 */
export class WhisperServerEngine implements SpeechEngine {
  readonly id = "whisper-server" as const;
  private child: ChildProcess | null = null;
  private baseUrl: string | null = null;
  private starting: Promise<string> | null = null;
  private state: State = "stopped";
  private lastError: string | undefined;
  private failures = 0;
  private lastFailureAt = 0;
  private active = 0;
  private idleTimer: NodeJS.Timeout | null = null;
  private tail: string[] = [];

  constructor(private readonly o: WhisperServerOptions) {}

  /** Child pid while running (tests and diagnostics). */
  get pid(): number | null {
    return this.child?.pid ?? null;
  }

  async status(): Promise<SpeechEngineStatus> {
    const binary = this.o.binary();
    const model = this.o.model();
    const available = binary !== null && model.path !== null;
    const detail = !binary ? INSTALL_HINT : !model.path ? modelMissing(model.id).message : (this.lastError ?? `${binary} with ${model.id}`);
    return { id: this.id, available, state: this.state, detail };
  }

  async transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript> {
    this.active++;
    this.clearIdle();
    try {
      const base = await this.ensureRunning();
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
    } catch (err) {
      if (err instanceof ServiceError) throw err;
      throw speechFailed(`whisper-server request failed: ${errorMessage(err)}${this.tailText()}`);
    } finally {
      this.active--;
      this.armIdle();
    }
  }

  async dispose(): Promise<void> {
    this.clearIdle();
    await this.stop();
  }

  private ensureRunning(): Promise<string> {
    if (this.state === "ready" && this.baseUrl && this.child) return Promise.resolve(this.baseUrl);
    this.starting ??= this.start().finally(() => (this.starting = null));
    return this.starting;
  }

  private backoffMs(): number {
    if (this.failures === 0) return 0;
    const min = this.o.backoffMinMs ?? SPEECH_RESTART_BACKOFF_MIN_MS;
    const max = this.o.backoffMaxMs ?? SPEECH_RESTART_BACKOFF_MAX_MS;
    return Math.min(max, min * 2 ** (this.failures - 1));
  }

  private async start(): Promise<string> {
    const wait = this.lastFailureAt + this.backoffMs() - Date.now();
    if (wait > 0) await sleep(wait);
    const binary = this.o.binary();
    if (!binary) throw binaryMissing();
    const model = this.o.model();
    if (!model.path) throw modelMissing(model.id);
    const port = await freePort();
    const base = loopbackUrl(port);
    this.state = "starting";
    this.tail = [];
    const child = spawn(binary, whisperServerArgs(port, model.path, this.o.vadModel()), { stdio: ["ignore", "pipe", "pipe"], env: this.o.env ?? process.env });
    this.child = child;
    const exited = new Promise<string>((resolve) => {
      child.once("error", (err) => resolve(err.message));
      child.once("exit", (code, signal) => resolve(`exited with ${signal ?? `code ${code}`}`));
    });
    for (const stream of [child.stdout, child.stderr]) stream?.on("data", (b: Buffer) => this.remember(b));
    void exited.then((why) => this.onExit(child, why));
    try {
      await this.waitReady(base, exited);
    } catch (err) {
      // When the child already exited, onExit has recorded the failure; count it once.
      if (this.child === child) {
        this.child = null;
        this.fail(errorMessage(err));
      }
      this.kill(child);
      throw speechFailed(`whisper-server did not start: ${errorMessage(err)}${this.tailText()}`);
    }
    this.baseUrl = base;
    this.state = "ready";
    this.failures = 0;
    this.lastError = undefined;
    return base;
  }

  private async waitReady(base: string, exited: Promise<string>): Promise<void> {
    let gone: string | null = null;
    void exited.then((why) => (gone = why));
    const deadline = Date.now() + (this.o.readyTimeoutMs ?? SPEECH_READY_TIMEOUT_MS);
    while (Date.now() < deadline) {
      if (gone) throw new Error(gone);
      try {
        // Old builds have no /health (404): any non-503 answer means the HTTP server is up.
        const res = await fetch(base + HEALTH_PATH, { signal: AbortSignal.timeout(SPEECH_READY_POLL_MS * 4) });
        await res.body?.cancel();
        if (res.status !== HTTP_LOADING) return;
      } catch {
        // Not listening yet.
      }
      await sleep(SPEECH_READY_POLL_MS);
    }
    throw new Error("timed out waiting for the model to load");
  }

  private onExit(child: ChildProcess, why: string): void {
    if (this.child !== child) return;
    this.child = null;
    this.baseUrl = null;
    if (this.state === "stopped") return;
    this.fail(`whisper-server ${why}`);
  }

  private fail(message: string): void {
    this.state = "failed";
    this.lastError = message;
    this.failures++;
    this.lastFailureAt = Date.now();
  }

  private remember(chunk: Buffer): void {
    this.tail.push(...chunk.toString("utf8").split("\n").filter(Boolean));
    if (this.tail.length > STDERR_TAIL_LINES) this.tail.splice(0, this.tail.length - STDERR_TAIL_LINES);
  }

  private tailText(): string {
    const lines = this.tail.slice(-ERROR_TAIL_LINES);
    return lines.length ? ` (${lines.join(" | ")})` : "";
  }

  private kill(child: ChildProcess): void {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }, CHILD_KILL_GRACE_MS).unref();
  }

  private async stop(): Promise<void> {
    const child = this.child;
    this.state = "stopped";
    this.child = null;
    this.baseUrl = null;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const gone = new Promise<void>((r) => child.once("exit", () => r()));
    this.kill(child);
    await gone;
  }

  private clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private armIdle(): void {
    this.clearIdle();
    if (this.active > 0 || !this.child) return;
    this.idleTimer = setTimeout(() => void this.stop(), this.o.idleMs());
    this.idleTimer.unref();
  }
}
