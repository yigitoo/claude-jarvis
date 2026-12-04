import { existsSync, statSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, join, resolve } from "node:path";
import { z } from "zod";
import { AgentIdSchema, IdSchema, type AgentId } from "@superskill/protocol";
import { ensureDir, readJson, slugify, writeJson } from "./util.js";

export const DEFAULT_PORT = 7777;

/**
 * Config dir resolution:
 *   1. $JARVIS_HOME
 *   2. ~/.jarvis if it already exists (classic dotdir)
 *   3. $XDG_CONFIG_HOME/jarvis if XDG_CONFIG_HOME is set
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
  tasksDir: string;
  idempotency: string;
  audit: string;
  adminSecret: string;
  daemonInfo: string;
  brainDir: string;
}

export function pathsFor(home: string): Paths {
  return {
    home,
    config: join(home, "config.json"),
    devices: join(home, "devices.json"),
    tasksDir: join(home, "tasks"),
    idempotency: join(home, "idempotency.json"),
    audit: join(home, "audit.jsonl"),
    adminSecret: join(home, "admin.secret"),
    daemonInfo: join(home, "daemon.json"),
    brainDir: join(home, "brain"),
  };
}

export const WorkspaceConfigSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(120),
  path: z.string().min(1),
});
export type WorkspaceConfig = z.infer<typeof WorkspaceConfigSchema>;

export const ConfigSchema = z.object({
  name: z.string().min(1).max(64).default(() => hostname().split(".")[0] || "computer"),
  port: z.number().int().min(1).max(65535).default(DEFAULT_PORT),
  /** Base URL the phone uses, e.g. https://mybox.tail1234.ts.net (from `tailscale serve`). */
  publicUrl: z.string().url().nullable().default(null),
  workspaces: z.array(WorkspaceConfigSchema).default([]),
  defaultAgent: AgentIdSchema.default("claude-code"),
  /** Auto-approve medium-risk tool calls in build mode (edits inside the workspace, test/build/lint). */
  autoApproveMedium: z.boolean().default(false),
  approvalTimeoutMs: z.number().int().min(10_000).max(3_600_000).default(10 * 60 * 1000),
  /** Optional Claude model id or alias; unset = Claude Code's own default. */
  model: z.string().min(1).nullable().default(null),
  maxTurns: z.number().int().min(1).max(1000).default(200),
  brain: z
    .object({
      enabled: z.boolean().default(true),
      /** Max characters of brain context injected into a new task. */
      contextChars: z.number().int().min(0).max(20_000).default(4000),
      contextPages: z.number().int().min(0).max(20).default(3),
    })
    .default({}),
  agents: z
    .object({
      gemini: z.object({ sandbox: z.boolean().default(false) }).default({}),
    })
    .default({}),
  /** Override where the built PWA lives (defaults to ../jarvis-app/dist next to the daemon). */
  appDir: z.string().nullable().default(null),
});
export type Config = z.infer<typeof ConfigSchema>;

/**
 * Config store. Re-reads config.json when its mtime changes so that
 * `jarvis workspace add` on the CLI is picked up by a running daemon.
 */
export class ConfigStore {
  readonly paths: Paths;
  private cached: Config | null = null;
  private mtime = -1;

  constructor(home: string = resolveJarvisHome()) {
    this.paths = pathsFor(home);
  }

  init(): void {
    ensureDir(this.paths.home);
    ensureDir(this.paths.tasksDir);
    if (!existsSync(this.paths.config)) this.save(ConfigSchema.parse({}));
  }

  get(): Config {
    let m = -2;
    try {
      m = statSync(this.paths.config).mtimeMs;
    } catch {
      /* missing -> defaults */
    }
    if (this.cached && m === this.mtime) return this.cached;
    const raw = readJson<unknown>(this.paths.config, {});
    const parsed = ConfigSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`Invalid ${this.paths.config}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    }
    this.cached = parsed.data;
    this.mtime = m;
    return parsed.data;
  }

  save(cfg: Config): void {
    ensureDir(this.paths.home);
    writeJson(this.paths.config, ConfigSchema.parse(cfg));
    this.cached = null;
    this.mtime = -1;
  }

  update(fn: (cfg: Config) => Config | void): Config {
    const cur = structuredClone(this.get());
    const next = fn(cur) ?? cur;
    this.save(next);
    return this.get();
  }

  /** CLI-only: workspaces can never be added through the HTTP API. */
  addWorkspace(path: string, name?: string): WorkspaceConfig {
    const abs = resolve(path);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) throw new Error(`Not a directory: ${abs}`);
    if (abs === resolve(homedir()) || abs === "/") throw new Error("Refusing to add your home directory or / as a workspace; pick a project folder.");
    let added!: WorkspaceConfig;
    this.update((cfg) => {
      if (cfg.workspaces.some((w) => resolve(w.path) === abs)) throw new Error(`Already a workspace: ${abs}`);
      const base = slugify(name ?? basename(abs), 40);
      let id = base;
      for (let i = 2; cfg.workspaces.some((w) => w.id === id); i++) id = `${base}-${i}`;
      added = { id, name: name ?? basename(abs), path: abs };
      cfg.workspaces.push(added);
    });
    return added;
  }

  removeWorkspace(idOrPath: string): WorkspaceConfig {
    let removed: WorkspaceConfig | undefined;
    this.update((cfg) => {
      const abs = resolve(idOrPath);
      const idx = cfg.workspaces.findIndex((w) => w.id === idOrPath || resolve(w.path) === abs);
      if (idx < 0) throw new Error(`No such workspace: ${idOrPath}`);
      removed = cfg.workspaces.splice(idx, 1)[0];
    });
    return removed!;
  }

  workspace(id: string): WorkspaceConfig | undefined {
    return this.get().workspaces.find((w) => w.id === id);
  }

  defaultAgent(): AgentId {
    return this.get().defaultAgent;
  }
}
