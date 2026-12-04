import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

/**
 * Config dir resolution:
 *   1. $JARVIS_HOME
 *   2. ~/.jarvis if it already exists
 *   3. $XDG_CONFIG_HOME/jarvis when XDG_CONFIG_HOME is set
 *   4. ~/.jarvis
 */
export function resolveJarvisHome(env: NodeJS.ProcessEnv = process.env): string {
  if (env.JARVIS_HOME) return resolve(env.JARVIS_HOME);
  const dot = join(homedir(), ".jarvis");
  if (existsSync(dot)) return dot;
  if (env.XDG_CONFIG_HOME) return join(env.XDG_CONFIG_HOME, "jarvis");
  return dot;
}

export interface Paths {
  home: string;
  config: string;
  devices: string;
  gestures: string;
  tasksDir: string;
  idempotency: string;
  audit: string;
  adminSecret: string;
  daemonInfo: string;
  brainDir: string;
  artifactsDir: string;
  /** Speech models (whisper.cpp ggml files), see src/speech/model-store.ts. */
  modelsDir: string;
}

export function pathsFor(home: string): Paths {
  return {
    home,
    config: join(home, "config.json"),
    devices: join(home, "devices.json"),
    gestures: join(home, "gestures.json"),
    tasksDir: join(home, "tasks"),
    idempotency: join(home, "idempotency.json"),
    audit: join(home, "audit.jsonl"),
    adminSecret: join(home, "admin.secret"),
    daemonInfo: join(home, "daemon.json"),
    brainDir: join(home, "brain"),
    artifactsDir: join(home, "artifacts"),
    modelsDir: join(home, "models"),
  };
}
