import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type { AgentId } from "@superskill/protocol";
import { CHILD_KILL_GRACE_MS, ERROR_TAIL_LINES, STDERR_TAIL_LINES } from "../constants.js";
import { pushBounded } from "../util/array.js";
import { tailLines } from "../util/text.js";
import { findOnPath } from "../util/which.js";
import type { TaskMode } from "@superskill/protocol";
import { materializeAttachments } from "./attachments.js";
import { CANCELLED_ERROR, type AgentAdapter, type AgentDetection, type AgentEvent, type AgentRunInput, type Usage } from "./types.js";

export interface CliCommand {
  bin: string;
  args: string[];
  /** Written to stdin, then closed (null = close immediately). */
  stdin: string | null;
}

/** Mutable per-run state shared by the line mapper and finish(). */
export interface CliRunState {
  text: string[];
  usage: Usage;
  error: string | null;
  /** Set when the stream reported a definitive outcome. */
  outcome: "success" | "failure" | null;
  /** Tool ids already announced (for CLIs that report start and completion separately). */
  announced: Set<string>;
}

export const newRunState = (): CliRunState => ({ text: [], usage: {}, error: null, outcome: null, announced: new Set() });

/**
 * Base for agents driven as a non-interactive CLI that prints JSONL. These agents
 * cannot relay per-tool approvals: each runs inside its own sandbox/approval mode,
 * chosen from the Jarvis task mode, and never in full-auto/yolo.
 */
export abstract class CliAgentAdapter implements AgentAdapter {
  abstract readonly id: AgentId;
  abstract readonly name: string;
  abstract readonly binary: string;
  readonly supportsApprovals = false;
  readonly supportsResume: boolean = true;
  readonly experimental: boolean = false;

  abstract command(input: AgentRunInput, bin: string, prompt: string): CliCommand;
  /** Map one parsed JSONL object to events; may update state. */
  abstract mapLine(obj: Record<string, unknown>, state: CliRunState): AgentEvent[];

  /** Extra availability check (auth files etc.); null = unknown. */
  protected authOk(): boolean | null {
    return null;
  }

  resolveBinary(): string | null {
    return findOnPath(this.binary);
  }

  async detect(): Promise<AgentDetection> {
    const bin = this.resolveBinary();
    const base = { id: this.id, name: this.name, supportsApprovals: false, supportsResume: this.supportsResume };
    const tag = this.experimental ? " (experimental)" : "";
    if (!bin) return { ...base, available: false, detail: `\`${this.binary}\` not found on PATH${tag}` };
    const auth = this.authOk();
    const detail = auth === false ? `found at ${bin}, but not signed in${tag}` : `found at ${bin}${tag}`;
    return { ...base, available: auth !== false, detail };
  }

  /** Non-Claude CLIs get Jarvis context and attachment paths inline in the prompt. */
  protected composePrompt(input: AgentRunInput, images: string): string {
    const context = input.systemAppend.trim() ? `<jarvis_context>\n${input.systemAppend.trim()}\n</jarvis_context>\n\n` : "";
    const note = input.mode === "plan" ? READ_ONLY_PLAN_NOTE : "";
    return `${context}${note}${images}${input.prompt}`;
  }

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const bin = this.resolveBinary();
    if (!bin) {
      yield { kind: "result", ok: false, text: "", error: `${this.name} CLI (\`${this.binary}\`) is not installed or not on PATH.` };
      return;
    }
    const attachments = materializeAttachments(input.cwd, input.taskId, input.attachments);
    try {
      yield* this.spawnAndStream(this.command(input, bin, this.composePrompt(input, attachments.preamble)), input);
    } finally {
      attachments.cleanup();
    }
  }

  /** Parse recorded JSONL output (used by tests and by spawnAndStream). */
  mapOutput(lines: Iterable<string>, state: CliRunState = newRunState()): AgentEvent[] {
    const out: AgentEvent[] = [];
    for (const line of lines) out.push(...this.mapRawLine(line, state));
    return out;
  }

  private mapRawLine(line: string, state: CliRunState): AgentEvent[] {
    const t = line.trim();
    if (!t.startsWith("{")) return [];
    try {
      return this.mapLine(JSON.parse(t) as Record<string, unknown>, state);
    } catch {
      return [];
    }
  }

  private async *spawnAndStream(cmd: CliCommand, input: AgentRunInput): AsyncIterable<AgentEvent> {
    const started = Date.now();
    const child = spawn(cmd.bin, cmd.args, { cwd: input.cwd, env: process.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stderr: string[] = [];
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d: string) => pushBounded(stderr, d, STDERR_TAIL_LINES));
    const kill = (): void => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), CHILD_KILL_GRACE_MS).unref();
    };
    input.signal.addEventListener("abort", kill, { once: true });
    child.stdin.end(cmd.stdin ?? undefined);
    const exit = new Promise<number | null>((resolve) => {
      child.on("close", resolve);
      child.on("error", (err) => {
        stderr.push(err.message);
        resolve(null);
      });
    });
    const state = newRunState();
    try {
      for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
        yield* this.mapRawLine(line, state);
      }
      yield this.finish(state, await exit, stderr.join(""), input.signal.aborted, Date.now() - started);
    } finally {
      input.signal.removeEventListener("abort", kill);
      if (child.exitCode === null) kill();
    }
  }

  finish(state: CliRunState, code: number | null, stderr: string, aborted: boolean, elapsedMs: number): AgentEvent {
    const usage: Usage = { ...state.usage, durationMs: state.usage.durationMs ?? elapsedMs };
    const text = state.text.join("").trim();
    if (aborted) return { kind: "result", ok: false, text, error: CANCELLED_ERROR, usage };
    if (code === 0 && state.outcome !== "failure") return { kind: "result", ok: true, text, usage };
    const tail = tailLines(stderr, ERROR_TAIL_LINES);
    return { kind: "result", ok: false, text, error: state.error ?? (tail || `${this.name} exited with code ${code}`), usage };
  }
}

/**
 * CLI agents get no per-tool approvals, so Jarvis cannot enforce plan mode's
 * "writes only under docs/superskill/**" boundary for them. They run ask AND plan
 * fully read-only in their own sandbox; only build may write.
 */
export const cliReadOnly = (mode: TaskMode): boolean => mode !== "build";

const READ_ONLY_PLAN_NOTE =
  "You are running read-only. Do not try to write files: return the plan, PRD or design in your reply and Jarvis will show it to the user.\n\n";

/** Small typed accessors for loosely-typed JSONL objects. */
export const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
