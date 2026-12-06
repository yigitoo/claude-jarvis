import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import {
  ERROR_TAIL_LINES,
  LOOPBACK_HOST,
  SPEECH_READY_POLL_MS,
  SPEECH_READY_TIMEOUT_MS,
  SPEECH_RESTART_BACKOFF_MAX_MS,
  SPEECH_RESTART_BACKOFF_MIN_MS,
  STDERR_TAIL_LINES,
} from "../constants.js";
import { errorMessage } from "../errors.js";
import { loopbackUrl } from "../util/url.js";
import { killWithGrace } from "./process.js";

export type SidecarState = "stopped" | "starting" | "ready" | "failed";

/** What to spawn. Built on every start, so it may throw (binary or model missing) before any child exists. */
export interface SidecarLaunch {
  bin: string;
  args: (port: number) => string[];
  env?: NodeJS.ProcessEnv;
}

export interface SidecarOptions {
  /** Name used in error messages ("whisper-server", "mlx_audio.server"). */
  name: string;
  launch: () => SidecarLaunch;
  /** GET path polled until it answers anything but 503. */
  healthPath: string;
  idleMs: () => number;
  /** Turns a start failure into the error callers see. */
  startError: (detail: string) => Error;
  readyTimeoutMs?: number;
  backoffMinMs?: number;
  backoffMaxMs?: number;
}

const HTTP_LOADING = 503;

export function freePort(): Promise<number> {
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

/**
 * One long-lived loopback HTTP child (whisper-server, mlx_audio.server): spawned lazily on the
 * first request, kept warm, stopped after `idleMs` without requests, restarted with exponential
 * backoff after a crash. It listens on 127.0.0.1 on a free port and is never exposed.
 */
export class LoopbackSidecar {
  private child: ChildProcess | null = null;
  private baseUrl: string | null = null;
  private starting: Promise<string> | null = null;
  /** Bumped by stop(): a start() that was waiting (backoff, port) must not launch after it. */
  private generation = 0;
  private _state: SidecarState = "stopped";
  private _lastError: string | undefined;
  private failures = 0;
  private lastFailureAt = 0;
  private active = 0;
  private idleTimer: NodeJS.Timeout | null = null;
  private tail: string[] = [];

  constructor(private readonly o: SidecarOptions) {}

  get pid(): number | null {
    return this.child?.pid ?? null;
  }

  get state(): SidecarState {
    return this._state;
  }

  get lastError(): string | undefined {
    return this._lastError;
  }

  /** Runs `fn` against the warm child (starting it if needed); the idle timer is paused meanwhile. */
  async use<T>(fn: (baseUrl: string) => Promise<T>): Promise<T> {
    this.active++;
    this.clearIdle();
    try {
      return await fn(await this.ensureRunning());
    } finally {
      this.active--;
      this.armIdle();
    }
  }

  /** The last lines the child printed, formatted for an error message (empty when none). */
  tailText(): string {
    const lines = this.tail.slice(-ERROR_TAIL_LINES);
    return lines.length ? ` (${lines.join(" | ")})` : "";
  }

  async stop(): Promise<void> {
    this.generation++;
    this.clearIdle();
    const child = this.child;
    this._state = "stopped";
    this.child = null;
    this.baseUrl = null;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const gone = new Promise<void>((r) => child.once("exit", () => r()));
    killWithGrace(child);
    await gone;
  }

  private ensureRunning(): Promise<string> {
    if (this._state === "ready" && this.baseUrl && this.child) return Promise.resolve(this.baseUrl);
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
    const gen = this.generation;
    const wait = this.lastFailureAt + this.backoffMs() - Date.now();
    if (wait > 0) await sleep(wait);
    const launch = this.o.launch();
    const port = await freePort();
    if (gen !== this.generation) throw this.o.startError(`${this.o.name} was stopped while starting`);
    const base = loopbackUrl(port);
    this._state = "starting";
    this.tail = [];
    const child = spawn(launch.bin, launch.args(port), { stdio: ["ignore", "pipe", "pipe"], env: launch.env ?? process.env, windowsHide: true, shell: false });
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
      killWithGrace(child);
      throw this.o.startError(`${this.o.name} did not start: ${errorMessage(err)}${this.tailText()}`);
    }
    this.baseUrl = base;
    this._state = "ready";
    this.failures = 0;
    this._lastError = undefined;
    return base;
  }

  private async waitReady(base: string, exited: Promise<string>): Promise<void> {
    let gone: string | null = null;
    void exited.then((why) => (gone = why));
    const deadline = Date.now() + (this.o.readyTimeoutMs ?? SPEECH_READY_TIMEOUT_MS);
    while (Date.now() < deadline) {
      if (gone) throw new Error(gone);
      try {
        // Any non-503 answer means the HTTP server is up (old whisper-server builds 404 on /health).
        const res = await fetch(base + this.o.healthPath, { signal: AbortSignal.timeout(SPEECH_READY_POLL_MS * 4) });
        await res.body?.cancel();
        if (res.status !== HTTP_LOADING) return;
      } catch {
        // Not listening yet.
      }
      await sleep(SPEECH_READY_POLL_MS);
    }
    throw new Error("timed out waiting for the server to come up");
  }

  private onExit(child: ChildProcess, why: string): void {
    if (this.child !== child) return;
    this.child = null;
    this.baseUrl = null;
    if (this._state === "stopped") return;
    this.fail(`${this.o.name} ${why}`);
  }

  private fail(message: string): void {
    this._state = "failed";
    this._lastError = message;
    this.failures++;
    this.lastFailureAt = Date.now();
  }

  private remember(chunk: Buffer): void {
    this.tail.push(...chunk.toString("utf8").split("\n").filter(Boolean));
    if (this.tail.length > STDERR_TAIL_LINES) this.tail.splice(0, this.tail.length - STDERR_TAIL_LINES);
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
