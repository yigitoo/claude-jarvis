import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AgentId, CheckServerResponse } from "@superskill/protocol";
import { runProcess } from "../speech/process.js";

/** POSIX single-quote: safe for any byte string except NUL. */
export function shQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** `cd` into a server path; "~/x" stays relative to the remote $HOME instead of being quoted literally. */
export function remoteCd(path: string): string {
  if (path === "~") return 'cd "$HOME"';
  if (path.startsWith("~/")) return `cd "$HOME"/${shQuote(path.slice(2))}`;
  return `cd ${shQuote(path)}`;
}

/** Where npm, bun, pipx and Homebrew put CLIs; a non-interactive SSH session often lacks them. */
export const REMOTE_PATH_PREFIX = 'PATH="$HOME/.local/bin:$HOME/.npm-global/bin:$HOME/.bun/bin:$HOME/.claude/local:/usr/local/bin:/opt/homebrew/bin:$PATH"';

/**
 * The one command line SSH runs: a login shell (so the user's profile sets PATH), cd into the
 * project, then exec the argv. Every argument is quoted; nothing from the request reaches a shell
 * unquoted.
 */
export function remoteCommand(path: string, argv: readonly string[], env: Readonly<Record<string, string>> = {}): string {
  const envPart = Object.entries(env)
    .filter(([k]) => /^[A-Z_][A-Z0-9_]*$/.test(k))
    .map(([k, v]) => `${k}=${shQuote(v)}`);
  const inner = `${REMOTE_PATH_PREFIX}; ${remoteCd(path)} && exec ${envPart.length ? `env ${envPart.join(" ")} ` : ""}${argv.map(shQuote).join(" ")}`;
  return `exec "\${SHELL:-/bin/sh}" -lc ${shQuote(inner)}`;
}

/** Environment worth forwarding to a remote Claude Code: SDK markers, never credentials. */
export function forwardableEnv(env: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined || !/^(CLAUDE_CODE_|CLAUDE_AGENT_SDK|CLAUDECODE$|MCP_)/.test(k)) continue;
    if (/TOKEN|KEY|SECRET|PASSWORD|OAUTH/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * The SDK spawns `command args` locally: the native claude binary, or node/bun plus a script.
 * On the server the same flags go to its own `claude`.
 */
export function remoteClaudeArgv(command: string, args: readonly string[]): string[] {
  const base = command.split(/[\\/]/).pop() ?? command;
  const rest = /^(node|bun|deno)(\.exe)?$/i.test(base) ? args.slice(1) : [...args];
  return ["claude", ...rest];
}

/** ssh argv that never prompts (keys or agent only), fails fast and keeps long runs alive. */
export function sshArgs(host: string, command: string, o: { tty?: boolean; connectTimeoutS?: number } = {}): string[] {
  if (host.startsWith("-")) throw new Error("Invalid host");
  return [
    "-T",
    "-o", "BatchMode=yes",
    "-o", `ConnectTimeout=${o.connectTimeoutS ?? 10}`,
    "-o", "ServerAliveInterval=30",
    "-o", "ServerAliveCountMax=4",
    "--",
    host,
    command,
  ];
}

/** Concrete Host aliases from ~/.ssh/config (patterns with * ? ! are skipped). */
export function parseSshConfigHosts(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*Host\s+(.+?)\s*$/i.exec(raw);
    if (!m) continue;
    for (const h of m[1]!.split(/\s+/)) {
      if (/[*?!]/.test(h) || h.startsWith("-") || out.includes(h)) continue;
      out.push(h);
    }
  }
  return out;
}

export function sshConfigHosts(file = join(homedir(), ".ssh", "config")): string[] {
  try {
    return parseSshConfigHosts(readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

const AGENT_BINARIES: Record<AgentId, string> = { "claude-code": "claude", codex: "codex", gemini: "gemini", opencode: "opencode" };
export const remoteAgentBinary = (id: AgentId): string => AGENT_BINARIES[id];

const CHECK_TIMEOUT_MS = 20_000;
const MARK = "__jarvis_ok__";

/** Parses the probe's stdout: the marker line, then one "agent:<id>" line per CLI found. */
export function parseProbe(stdout: string): { reached: boolean; agents: AgentId[]; path: string | null } {
  const lines = stdout.split(/\r?\n/).map((l) => l.trim());
  const agents = (Object.keys(AGENT_BINARIES) as AgentId[]).filter((id) => lines.includes(`agent:${id}`));
  const dir = lines.find((l) => l.startsWith("dir:/"));
  return { reached: lines.includes(MARK), agents, path: dir ? dir.slice(4) : null };
}

/** Connects once: is the server reachable without a password, does the folder exist, which agents are there. */
export async function checkServer(host: string, path: string, run = runProcess): Promise<CheckServerResponse> {
  const probes = (Object.entries(AGENT_BINARIES) as [AgentId, string][]).map(([id, bin]) => `command -v ${bin} >/dev/null 2>&1 && echo agent:${id}`);
  const inner = `${REMOTE_PATH_PREFIX}; ${remoteCd(path)} || { echo "__jarvis_nodir__"; exit 3; }; echo ${MARK}; echo "dir:$(pwd -P)"; ${probes.join("; ")}; exit 0`;
  const cmd = `exec "\${SHELL:-/bin/sh}" -lc ${shQuote(inner)}`;
  let r;
  try {
    r = await run("ssh", sshArgs(host, cmd), { timeoutMs: CHECK_TIMEOUT_MS });
  } catch (err) {
    return { ok: false, detail: `Couldn't start ssh: ${(err as Error).message}`, agents: [], path: null };
  }
  if (r.timedOut) return { ok: false, detail: `No answer from ${host} within ${CHECK_TIMEOUT_MS / 1000} s.`, agents: [], path: null };
  if (r.stdout.includes("__jarvis_nodir__")) return { ok: false, detail: `Connected, but ${path} doesn't exist on ${host}.`, agents: [], path: null };
  const probe = parseProbe(r.stdout);
  if (!probe.reached) {
    const why = r.stderr.trim().split("\n").filter(Boolean).slice(-1)[0] ?? `ssh exited with ${r.code}`;
    const hint = /permission denied/i.test(why) ? " Add your SSH key to the server first (ssh-copy-id)." : "";
    return { ok: false, detail: `Couldn't connect to ${host}: ${why}.${hint}`, agents: [], path: null };
  }
  if (probe.agents.length === 0) return { ok: true, detail: `Connected to ${host}, but no coding agent is installed there yet.`, agents: [], path: probe.path };
  return { ok: true, detail: `Connected to ${host}.`, agents: probe.agents, path: probe.path };
}
