import { CorruptFileError } from "../util/fs.js";
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, resolve } from "node:path";
import { ensureDir, readJson, writeJson } from "../util/fs.js";
import { slugify } from "../util/text.js";
import { pathsFor, resolveJarvisHome, type Paths } from "./paths.js";
import { ActionConfigSchema, ConfigSchema, type ActionConfig, type Config, type WorkspaceConfig } from "./schema.js";

export class ConfigError extends Error {
  override name = "ConfigError";
}

const MISSING_MTIME = -2;

/** Unique id from a base slug, avoiding ids already taken. */
function uniqueId(base: string, taken: (id: string) => boolean): string {
  let id = base;
  for (let i = 2; taken(id); i++) id = `${base}-${i}`;
  return id;
}

/**
 * config.json store. Re-reads the file when its mtime changes so CLI edits
 * (`jarvis workspace add`, `jarvis action add`) reach a running daemon.
 * Local folders are only added here; servers, repositories and actions can also be added over the API.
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
    const m = existsSync(this.paths.config) ? statSync(this.paths.config).mtimeMs : MISSING_MTIME;
    if (this.cached && m === this.mtime) return this.cached;
    let raw: unknown;
    try {
      raw = readJson<unknown>(this.paths.config, {});
    } catch (err) {
      // Not JSON at all (a half-saved edit): a clear 503 config_invalid, not an opaque 500.
      if (err instanceof CorruptFileError) throw new ConfigError(`Invalid ${this.paths.config}: ${err.message}`);
      throw err;
    }
    const parsed = ConfigSchema.safeParse(raw);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new ConfigError(`Invalid ${this.paths.config}: ${issues}`);
    }
    this.cached = parsed.data;
    this.mtime = m;
    return parsed.data;
  }

  save(cfg: Config): void {
    ensureDir(this.paths.home);
    writeJson(this.paths.config, ConfigSchema.parse(cfg));
    this.cached = null;
  }

  update(fn: (cfg: Config) => void): Config {
    const cur = structuredClone(this.get());
    fn(cur);
    this.save(cur);
    return this.get();
  }

  workspace(id: string): WorkspaceConfig | undefined {
    return this.get().workspaces.find((w) => w.id === id);
  }

  addWorkspace(path: string, name?: string, extra: { repo?: string } = {}): WorkspaceConfig {
    const abs = resolve(path);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) throw new ConfigError(`Not a directory: ${abs}`);
    if (abs === resolve(homedir()) || abs === resolve("/")) throw new ConfigError("Refusing to add your home directory or / as a workspace; pick a project folder.");
    let added: WorkspaceConfig | undefined;
    this.update((cfg) => {
      if (cfg.workspaces.some((w) => resolve(w.path) === abs)) throw new ConfigError(`Already a workspace: ${abs}`);
      const id = uniqueId(slugify(name ?? basename(abs), 40), (x) => cfg.workspaces.some((w) => w.id === x));
      added = { id, name: name ?? basename(abs), path: abs, ...(extra.repo ? { repo: extra.repo } : {}) };
      cfg.workspaces.push(added);
    });
    return added!;
  }

  /** A project on a server: `path` is a path there, reached over SSH as `host`. */
  addRemoteWorkspace(host: string, path: string, name?: string, extra: { repo?: string } = {}): WorkspaceConfig {
    const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
    if (clean === "/" || clean === "~") throw new ConfigError("Pick a project folder on the server, not / or your home directory.");
    let added: WorkspaceConfig | undefined;
    this.update((cfg) => {
      if (cfg.workspaces.some((w) => w.host === host && w.path === clean)) throw new ConfigError(`Already a project: ${host}:${clean}`);
      const label = name ?? (basename(clean) || host);
      const id = uniqueId(slugify(`${label}`, 40), (x) => cfg.workspaces.some((w) => w.id === x));
      added = { id, name: label, path: clean, host, ...(extra.repo ? { repo: extra.repo } : {}) };
      cfg.workspaces.push(added);
    });
    return added!;
  }

  removeWorkspace(idOrPath: string): WorkspaceConfig {
    let removed: WorkspaceConfig | undefined;
    this.update((cfg) => {
      const idx = cfg.workspaces.findIndex((w) => w.id === idOrPath || resolve(w.path) === resolve(idOrPath));
      if (idx < 0) throw new ConfigError(`No such workspace: ${idOrPath}`);
      removed = cfg.workspaces.splice(idx, 1)[0];
    });
    return removed!;
  }

  action(id: string): ActionConfig | undefined {
    return this.get().actions.find((a) => a.id === id);
  }

  addAction(input: Omit<ActionConfig, "id"> & { id?: string }): ActionConfig {
    let added: ActionConfig | undefined;
    this.update((cfg) => {
      const id = input.id ?? uniqueId(slugify(input.name, 40), (x) => cfg.actions.some((a) => a.id === x));
      if (cfg.actions.some((a) => a.id === id)) throw new ConfigError(`Action id already exists: ${id}`);
      const parsed = ActionConfigSchema.safeParse({ ...input, id });
      if (!parsed.success) throw new ConfigError(parsed.error.issues.map((i) => i.message).join("; "));
      if (parsed.data.task && !cfg.workspaces.some((w) => w.id === parsed.data.task?.workspaceId)) {
        throw new ConfigError(`Unknown workspace: ${parsed.data.task.workspaceId}`);
      }
      added = parsed.data;
      cfg.actions.push(added);
    });
    return added!;
  }

  removeAction(id: string): ActionConfig {
    let removed: ActionConfig | undefined;
    this.update((cfg) => {
      const idx = cfg.actions.findIndex((a) => a.id === id);
      if (idx < 0) throw new ConfigError(`No such action: ${id}`);
      removed = cfg.actions.splice(idx, 1)[0];
    });
    return removed!;
  }
}
