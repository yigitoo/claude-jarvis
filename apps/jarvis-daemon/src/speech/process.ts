import { spawn, type ChildProcess } from "node:child_process";
import { CHILD_KILL_GRACE_MS } from "../constants.js";

/** SIGTERM now, SIGKILL after the grace period if the child is still there. No-op once it exited. */
export function killWithGrace(child: ChildProcess, graceMs = CHILD_KILL_GRACE_MS): void {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }, graceMs).unref();
}

export interface RunResult {
  /** Exit code, or null when the child was killed by a signal. */
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  /** The timeout fired and the child was killed. */
  timedOut: boolean;
}

export interface RunOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  env?: NodeJS.ProcessEnv;
  /** Written to the child's stdin, which is then closed. */
  input?: string;
}

/**
 * Runs one short-lived child (argv, never a shell), collects stdout and stderr, and kills it
 * when the timeout fires or the caller aborts. Rejects only when the binary cannot be spawned
 * or the caller aborted; a non-zero exit is reported in the result.
 */
export function runProcess(bin: string, args: readonly string[], o: RunOptions): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (o.signal?.aborted) return reject(o.signal.reason instanceof Error ? o.signal.reason : new Error("aborted"));
    const child = spawn(bin, [...args], { stdio: [o.input === undefined ? "ignore" : "pipe", "pipe", "pipe"], env: o.env ?? process.env, windowsHide: true, shell: false });
    if (o.input !== undefined) {
      child.stdin?.on("error", () => undefined); // the child may exit before reading it all
      child.stdin?.end(o.input);
    }
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout?.on("data", (b: Buffer) => out.push(b));
    child.stderr?.on("data", (b: Buffer) => err.push(b));
    let timedOut = false;
    let aborted = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killWithGrace(child);
    }, o.timeoutMs);
    const onAbort = (): void => {
      aborted = true;
      killWithGrace(child);
    };
    o.signal?.addEventListener("abort", onAbort, { once: true });
    const done = (): void => {
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", onAbort);
    };
    child.once("error", (e) => {
      done();
      reject(e);
    });
    child.once("close", (code, signal) => {
      done();
      if (aborted) return reject(new Error("aborted"));
      resolve({ code, signal, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8"), timedOut });
    });
  });
}
