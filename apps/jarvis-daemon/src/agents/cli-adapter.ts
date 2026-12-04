import { spawn } from "node:child_process";
import { accessSync, constants, existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { createInterface } from "node:readline";
import type { AgentId } from "@superskill/protocol";
import type { AgentAdapter, AgentEvent, AgentRunInput } from "./types.js";

export function findOnPath(cmd: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const exts = process.platform === "win32" ? (env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, cmd + ext);
      try {
        accessSync(p, constants.X_OK);
        return p;
      } catch {
        /* keep looking */
      }
    }
  }
  return null;
}

export interface CliCommand {
  bin: string;
  args: string[];
  /** Written to stdin then closed (null = close stdin immediately). */
  stdin: string | null;
}

/** Mutable per-run state shared by the line mapper and finish(). */
export interface CliRunState {
  sessionId: string | null;
  text: string[];
  usage: { inputTokens?: number; outputTokens?: number; costUsd?: number; durationMs?: number };
  error: string | null;
  /** Set when the stream reported a definitive end (success or failure). */
  done: { ok: boolean } | null;
}

export function newRunState(): CliRunState {
  return { sessionId: null, text: [], usage: {}, error: null, done: null };
}

/**
 * Base class for agents driven as a non-interactive CLI that prints JSONL.
 * Non-Claude agents cannot relay per-tool approvals: they run inside their own
 * sandbox / approval mode chosen from the Jarvis task mode (never full-auto).
 */
export abstract class CliAgentAdapter implements AgentAdapter {
  abstract readonly id: AgentId;
  abstract readonly name: string;
  abstract readonly binary: string;
  readonly supportsApprovals = false;
  readonly supportsResume: boolean = true;
  readonly experimental: boolean = false;

  /** Build argv for a run. */
  abstract command(input: AgentRunInput, bin: string): CliCommand;
  /** Map one parsed JSONL object to events; may update state. */
  abstract mapLine(obj: Record<string, unknown>, state: CliRunState): AgentEvent[];
  /** Extra availability check (e.g. auth files). */
  protected authHint(): { ok: boolean | null; detail: string } {
    return { ok: null, detail: "" };
  }

  /** Override for tests. */
  resolveBinary(): string | null {
    return findOnPath(this.binary);
  }

  async detect() {
    const bin = this.resolveBinary();
    const base = { id: this.id, name: this.name, supportsApprovals: false, supportsResume: this.supportsResume };
    if (!bin) return { ...base, available: false, detail: `\`${this.binary}\` not found on PATH${this.experimental ? " (experimental adapter)" : ""}` };
    const auth = this.authHint();
    return {
      ...base,
      available: auth.ok !== false,
      detail: [auth.detail || `found at ${bin}`, this.experimental ? "experimental" : ""].filter(Boolean).join("; "),
    };
  }

  /** Compose the full prompt: non-Claude CLIs get Jarvis context inline. */
  protected composePrompt(input: AgentRunInput): string {
    if (!input.systemAppend.trim()) return input.prompt;
    return `<jarvis_context>\n${input.systemAppend.trim()}\n</jarvis_context>\n\n${input.prompt}`;
  }

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const bin = this.resolveBinary();
    if (!bin) {
      yield { kind: "result", ok: false, text: "", error: `${this.name} CLI (\`${this.binary}\`) is not installed or not on PATH.` };
      return;
    }
    yield* this.runCommand(this.command(input, bin), input);
  }

  /** Spawn + stream JSONL. Separated so tests can feed recorded output through `mapLine`. */
  protected async *runCommand(cmd: CliCommand, input: AgentRunInput): AsyncIterable<AgentEvent> {
    const started = Date.now();
    const child = spawn(cmd.bin, cmd.args, {
      cwd: input.cwd,
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const stderr: string[] = [];
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d: string) => {
      stderr.push(d);
      if (stderr.length > 50) stderr.shift();
    });
    const kill = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    };
    input.signal.addEventListener("abort", kill, { once: true });
    if (cmd.stdin !== null) child.stdin.end(cmd.stdin);
    else child.stdin.end();

    const exit = new Promise<number | null>((resolve) => {
      child.on("close", (code) => resolve(code));
      child.on("error", (err) => {
        stderr.push(String(err.message));
        resolve(-1);
      });
    });

    const state = newRunState();
    const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
    try {
      for await (const line of rl) {
        const t = line.trim();
        if (!t.startsWith("{")) continue;
        let obj: Record<string, unknown>;
        try {
          obj = JSON.parse(t) as Record<string, unknown>;
        } catch {
          continue;
        }
        for (const ev of this.mapLine(obj, state)) yield ev;
      }
      const code = await exit;
      yield this.finish(state, code, stderr.join(""), input.signal.aborted, Date.now() - started);
    } finally {
      input.signal.removeEventListener("abort", kill);
      if (child.exitCode === null) kill();
    }
  }

  finish(state: CliRunState, code: number | null, stderr: string, aborted: boolean, elapsedMs: number): AgentEvent {
    const usage = { ...state.usage, durationMs: state.usage.durationMs ?? elapsedMs };
    const text = state.text.join("").trim();
    if (aborted) return { kind: "result", ok: false, text, error: "Cancelled.", usage };
    const ok = state.done ? state.done.ok : code === 0;
    if (ok && code === 0) return { kind: "result", ok: true, text, usage };
    const tail = stderr.trim().split("\n").slice(-3).join(" | ");
    return { kind: "result", ok: false, text, error: state.error ?? (tail || `${this.name} exited with code ${code}`), usage };
  }
}

export function fileExists(p: string): boolean {
  return existsSync(p);
}
