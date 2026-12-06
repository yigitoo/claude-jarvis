import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { GithubReposResponse } from "@superskill/protocol";
import { ConfigError, type ConfigStore } from "../config/config.js";
import type { WorkspaceConfig } from "../config/schema.js";
import { runProcess, type RunResult } from "../speech/process.js";
import { findOnPath } from "../util/which.js";

const LIST_TIMEOUT_MS = 30_000;
const CLONE_TIMEOUT_MS = 10 * 60_000;
const LIST_LIMIT = 200;
/** How long one gh lookup is reused: a new repository shows up within this. */
const GH_CACHE_MS = 2 * 60_000;

interface GhState {
  status: "ready" | "missing" | "signed-out";
  account: string | null;
  orgs: string[];
  all: GhRepo[];
}

type Run = (bin: string, args: readonly string[], o: { timeoutMs: number }) => Promise<RunResult>;

interface GhRepo {
  nameWithOwner: string;
  description: string | null;
  isPrivate: boolean;
  updatedAt: string;
}

/**
 * GitHub through the `gh` CLI the person already signed in with: list their repositories and
 * clone one into ~/.jarvis/repos/<owner>/<name>, which then becomes an ordinary project. The
 * folder is always chosen here, never by the request.
 */
export class GithubRepos {
  constructor(
    private readonly config: ConfigStore,
    private readonly run: Run = runProcess,
    private readonly gh: () => string | null = () => findOnPath("gh"),
  ) {}

  get reposDir(): string {
    return join(this.config.paths.home, "repos");
  }

  dest(repo: string): string {
    const [owner, name] = repo.split("/") as [string, string];
    return join(this.reposDir, owner, name);
  }

  private cloned(repo: string): WorkspaceConfig | undefined {
    const lower = repo.toLowerCase();
    return this.config.get().workspaces.find((w) => !w.host && (w.repo?.toLowerCase() === lower || w.path === this.dest(repo)));
  }

  /** "owner/name" a GitHub remote URL points at (https or ssh form), lower-cased; null otherwise. */
  static repoOfRemote(url: string): string | null {
    const m = /github\.com[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(\.git)?\/?$/i.exec(url.trim());
    return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
  }

  /** Local folders whose origin is a GitHub repository, so a repo already here opens instead of cloning again. */
  private async localOrigins(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const local = this.config.get().workspaces.filter((w) => !w.host && !w.repo && existsSync(join(w.path, ".git")));
    await Promise.all(
      local.map(async (w) => {
        try {
          const r = await this.run("git", ["-C", w.path, "remote", "get-url", "origin"], { timeoutMs: 5_000 });
          const repo = r.code === 0 ? GithubRepos.repoOfRemote(r.stdout) : null;
          if (repo && !out.has(repo)) out.set(repo, w.id);
        } catch {
          // No git, or not readable: treat it as not a clone.
        }
      }),
    );
    return out;
  }

  /** What gh said last (sign-in, owners, repositories): listing every owner takes seconds. */
  private ghState: { at: number; value: Promise<GhState> } | null = null;

  /** Starts the gh lookup ahead of time (at daemon start), so Settings doesn't sit on "Checking…". */
  warm(): void {
    void this.state().catch(() => undefined);
  }

  /**
   * The gh lookup: fresh, or (once it is older than GH_CACHE_MS) the last good one at once while a
   * new lookup runs behind it. Only the very first request waits for gh.
   */
  private state(): Promise<GhState> {
    const now = Date.now();
    if (this.ghState && now - this.ghState.at < GH_CACHE_MS) return this.ghState.value;
    if (!this.refreshing) {
      const value = this.fetchState();
      this.refreshing = value;
      value.then(
        () => {
          this.ghState = { at: Date.now(), value };
        },
        () => undefined, // a failure is not kept: the next request asks gh again
      ).finally(() => {
        if (this.refreshing === value) this.refreshing = null;
      });
    }
    return this.ghState?.value ?? this.refreshing!;
  }

  private refreshing: Promise<GhState> | null = null;

  private async fetchState(): Promise<GhState> {
    const gh = this.gh();
    if (!gh) return { status: "missing", account: null, orgs: [], all: [] };
    const who = await this.run(gh, ["api", "user", "--jq", ".login"], { timeoutMs: LIST_TIMEOUT_MS });
    if (who.code !== 0) return { status: "signed-out", account: null, orgs: [], all: [] };
    const account = who.stdout.trim();
    // Organizations the sign-in can see (needs the read:org scope gh asks for by default).
    const orgsRun = await this.run(gh, ["api", "user/orgs", "--paginate", "--jq", ".[].login"], { timeoutMs: LIST_TIMEOUT_MS });
    const orgs = orgsRun.code === 0 ? orgsRun.stdout.split("\n").map((s) => s.trim()).filter(Boolean) : [];
    const fields = ["--limit", String(LIST_LIMIT), "--json", "nameWithOwner,description,isPrivate,updatedAt"];
    const lists = await Promise.all(
      [null, ...orgs].map(async (owner) => {
        const r = await this.run(gh, ["repo", "list", ...(owner ? [owner] : []), ...fields], { timeoutMs: LIST_TIMEOUT_MS });
        if (r.code !== 0) {
          // Your own list must load; an organization that blocks the app is just left out.
          if (!owner) throw new Error(r.stderr.trim() || "gh repo list failed");
          return [];
        }
        return JSON.parse(r.stdout) as GhRepo[];
      }),
    );
    const seen = new Set<string>();
    const all = lists.flat().filter((x) => (seen.has(x.nameWithOwner) ? false : (seen.add(x.nameWithOwner), true)));
    return { status: "ready", account: account || null, orgs, all };
  }

  async list(): Promise<GithubReposResponse> {
    const st = await this.state();
    if (st.status !== "ready") return { status: st.status, account: null, repos: [] };
    // Which ones are here already is worked out fresh each time: a clone may have just happened.
    const origins = await this.localOrigins();
    const repos = [...st.all]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((x) => ({ repo: x.nameWithOwner, description: x.description || null, private: x.isPrivate, updatedAt: x.updatedAt, workspaceId: this.cloned(x.nameWithOwner)?.id ?? origins.get(x.nameWithOwner.toLowerCase()) ?? null }));
    return { status: "ready", account: st.account, repos, owners: [...(st.account ? [st.account] : []), ...st.orgs] };
  }

  async clone(repo: string): Promise<{ workspace: WorkspaceConfig; created: boolean }> {
    const existing = this.cloned(repo);
    if (existing) return { workspace: existing, created: false };
    const gh = this.gh();
    if (!gh) throw new ConfigError("The GitHub CLI (gh) isn't installed on this computer.");
    const dest = this.dest(repo);
    if (!existsSync(join(dest, ".git"))) {
      if (existsSync(dest)) throw new ConfigError(`${dest} already exists and isn't a git repository.`);
      mkdirSync(dirname(dest), { recursive: true });
      const r = await this.run(gh, ["repo", "clone", repo, dest], { timeoutMs: CLONE_TIMEOUT_MS });
      if (r.timedOut) throw new ConfigError(`Cloning ${repo} took too long.`);
      if (r.code !== 0) throw new ConfigError(r.stderr.trim().split("\n").slice(-1)[0] || `Couldn't clone ${repo}.`);
    }
    return { workspace: this.config.addWorkspace(dest, repo.split("/")[1], { repo }), created: true };
  }
}
