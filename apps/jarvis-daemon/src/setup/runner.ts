import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { findOnPath } from "../util/which.js";

/**
 * Every external command `jarvis setup` runs goes through one Runner, so tests can
 * assert exactly what would run and `--dry-run` can refuse every write.
 */
export interface RunSpec {
  cmd: string;
  args: readonly string[];
  /** true when the command changes something (installs, starts, writes); false for read-only probes. */
  write: boolean;
  /** Inherit the terminal (the user sees the command's own output). Default: capture. */
  inherit?: boolean;
  /** Start detached, output appended to this file, and return at once (the daemon). */
  detachedLog?: string;
  timeoutMs?: number;
}

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface Runner {
  run(spec: RunSpec): Promise<RunResult>;
  /** Absolute path of an executable on PATH, or null. */
  which(cmd: string): string | null;
}

export class ForbiddenCommandError extends Error {
  override name = "ForbiddenCommandError";
}

/**
 * Jarvis must never be published on the public internet. `tailscale funnel` (or `serve --funnel`)
 * does exactly that, so the runner refuses it no matter who asks.
 */
export function assertAllowed(spec: Pick<RunSpec, "cmd" | "args">): void {
  const base = spec.cmd.split(/[\\/]/).pop()?.replace(/\.exe$/i, "").toLowerCase();
  if (base === "tailscale" && spec.args.some((a) => /^-{0,2}funnel\b/i.test(a))) {
    throw new ForbiddenCommandError("Refusing to run tailscale funnel: it would put Jarvis on the public internet. Use tailscale serve.");
  }
  if (base === "sudo" || base === "doas") throw new ForbiddenCommandError("jarvis setup never runs commands as root.");
}

/** Shell-style rendering for showing a command before it runs. */
export function formatCommand(cmd: string, args: readonly string[]): string {
  const q = (s: string): string => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
  return [cmd, ...args].map(q).join(" ");
}

const DEFAULT_TIMEOUT_MS = 10 * 60_000;

/** The real runner (child_process.spawn, never a shell). */
export const processRunner: Runner = {
  which: (cmd) => findOnPath(cmd),
  run(spec) {
    assertAllowed(spec);
    if (spec.detachedLog) {
      const fd = openSync(spec.detachedLog, "a", 0o600);
      try {
        const child = spawn(spec.cmd, [...spec.args], { detached: true, stdio: ["ignore", fd, fd] });
        child.unref();
      } finally {
        closeSync(fd);
      }
      return Promise.resolve({ code: 0, stdout: "", stderr: "" });
    }
    return new Promise((resolve) => {
      const child = spawn(spec.cmd, [...spec.args], {
        stdio: spec.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
        timeout: spec.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      });
      let stdout = "";
      let stderr = "";
      child.stdout?.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
      child.stderr?.on("data", (d: Buffer) => (stderr += d.toString("utf8")));
      child.on("error", (err) => resolve({ code: 127, stdout, stderr: stderr + err.message }));
      child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    });
  },
};
