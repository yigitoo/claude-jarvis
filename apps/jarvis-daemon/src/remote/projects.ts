import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ConfigError } from "../config/config.js";
import { runProcess, type RunResult } from "../speech/process.js";
import { REMOTE_PATH_PREFIX, shQuote, sshArgs } from "./ssh.js";

type Run = (cmd: string, args: readonly string[], o: { timeoutMs: number }) => Promise<RunResult>;

const NEW_TIMEOUT_MS = 30_000;
const CLONE_TIMEOUT_MS = 10 * 60_000;
const DONE = "__jarvis_path__:";

/** Runs a shell script on the server with the login PATH, without a prompt. */
async function onServer(host: string, script: string, timeoutMs: number, run: Run): Promise<string> {
  const cmd = `exec "\${SHELL:-/bin/sh}" -lc ${shQuote(`${REMOTE_PATH_PREFIX}; ${script}`)}`;
  const r = await run("ssh", sshArgs(host, cmd), { timeoutMs });
  if (r.timedOut) throw new ConfigError(`No answer from ${host} in time.`);
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith(DONE));
  if (r.code !== 0 || !line) throw new ConfigError(r.stderr.trim().split("\n").filter(Boolean).slice(-1)[0] || `Failed on ${host} (exit ${r.code}).`);
  return line.slice(DONE.length).trim();
}

/**
 * Clones a GitHub repository on the server into ~/.jarvis/repos/<owner>/<name> with the server's
 * own gh sign-in (git over https when gh is missing). Returns the folder's absolute path there.
 * An existing clone is reused.
 */
export async function cloneOnServer(host: string, repo: string, run: Run = runProcess): Promise<string> {
  const rel = `.jarvis/repos/${repo}`;
  const q = shQuote(repo);
  const script = [
    `cd "$HOME"`,
    `mkdir -p ${shQuote(rel.slice(0, rel.lastIndexOf("/")))}`,
    `if [ ! -d ${shQuote(`${rel}/.git`)} ]; then if command -v gh >/dev/null 2>&1; then gh repo clone ${q} ${shQuote(rel)}; else git clone ${shQuote(`https://github.com/${repo}.git`)} ${shQuote(rel)}; fi || exit 1; fi`,
    `cd ${shQuote(rel)} && echo "${DONE}$(pwd -P)"`,
  ].join(" && ");
  return onServer(host, script, CLONE_TIMEOUT_MS, run);
}

/** Makes ~/.jarvis/projects/<name> with git on the server; refuses a folder that is already there. */
export async function newProjectOnServer(host: string, name: string, run: Run = runProcess): Promise<string> {
  const rel = `.jarvis/projects/${name}`;
  const script = [`cd "$HOME"`, `if [ -e ${shQuote(rel)} ]; then echo "${name} already exists on the server" >&2; exit 1; fi`, `mkdir -p ${shQuote(rel)}`, `cd ${shQuote(rel)}`, `git init -q`, `echo "${DONE}$(pwd -P)"`].join(" && ");
  return onServer(host, script, NEW_TIMEOUT_MS, run);
}

/** Makes <jarvis home>/projects/<name> with git on this computer. */
export async function newProjectHere(home: string, name: string, run: Run = runProcess): Promise<string> {
  const dest = join(home, "projects", name);
  if (existsSync(dest)) throw new ConfigError(`${dest} already exists.`);
  mkdirSync(dest, { recursive: true });
  const r = await run("git", ["-C", dest, "init", "-q"], { timeoutMs: NEW_TIMEOUT_MS });
  if (r.code !== 0) throw new ConfigError(r.stderr.trim() || "git init failed");
  return dest;
}
