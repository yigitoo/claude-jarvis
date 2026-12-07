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
  /** The hub database (SQLite, WAL): users, devices, chats, lists. */
  db: string;
  devices: string;
  gestures: string;
  schedules: string;
  /** Where tasks were kept before the database (migrated once, then renamed .migrated). */
  tasksDir: string;
  idempotency: string;
  audit: string;
  adminSecret: string;
  daemonInfo: string;
  brainDir: string;
  artifactsDir: string;
  /** Files shared on the Hub: hub/<item id>/<name>. */
  hubDir: string;
  /** Each user's Library: library/<user id>/<file id> (+ .thumb). */
  libraryDir: string;
  avatarsDir: string;
  /** Speech models (whisper.cpp ggml files), see src/speech/model-store.ts. */
  modelsDir: string;
  /** Per-project context files: projects/<workspaceId>/context/<file>. */
  projectsDir: string;
  /** Mail app password (owner-only file; never in config.json). */
  emailSecret: string;
  /** {accountId: password}, owner-only. */
  emailSecrets: string;
  /** Outbox (scheduled and sent mail) and saved templates. */
  emailStore: string;
  /** The vault's AES-256 key (32 random bytes, owner-only): it encrypts saved database secrets. */
  vaultKey: string;
}

export function pathsFor(home: string): Paths {
  return {
    home,
    config: join(home, "config.json"),
    db: join(home, "jarvis.db"),
    devices: join(home, "devices.json"),
    gestures: join(home, "gestures.json"),
    schedules: join(home, "schedules.json"),
    tasksDir: join(home, "tasks"),
    idempotency: join(home, "idempotency.json"),
    audit: join(home, "audit.jsonl"),
    adminSecret: join(home, "admin.secret"),
    daemonInfo: join(home, "daemon.json"),
    brainDir: join(home, "brain"),
    artifactsDir: join(home, "artifacts"),
    hubDir: join(home, "hub"),
    libraryDir: join(home, "library"),
    avatarsDir: join(home, "avatars"),
    modelsDir: join(home, "models"),
    projectsDir: join(home, "projects"),
    emailSecret: join(home, "email.secret"),
    emailSecrets: join(home, "email.secrets.json"),
    emailStore: join(home, "email.json"),
    vaultKey: join(home, "vault.key"),
  };
}
