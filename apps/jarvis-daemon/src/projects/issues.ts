import { join } from "node:path";
import { LEGACY_OWNER, type JarvisDb } from "../db/database.js";
import { registerJsonMigration } from "../db/migrate-json.js";
import { readJson } from "../util/fs.js";
import type { Issue, IssueList, IssueState, PatchTodoRequest, Todo } from "@superskill/protocol";
import type { WorkspaceConfig } from "../config/schema.js";
import { ProblemCode, ServiceError } from "../errors.js";
import { GithubRepos } from "../remote/github.js";
import { shQuote, sshArgs } from "../remote/ssh.js";
import { runProcess, type RunResult } from "../speech/process.js";
import { newId } from "../util/id.js";
import { findOnPath } from "../util/which.js";

type Run = (cmd: string, args: readonly string[], o: { timeoutMs: number }) => Promise<RunResult>;

const GH_TIMEOUT_MS = 20_000;
const TODOS_MAX = 500;

interface TodoRow {
  id: string;
  title: string;
  done: number;
  created_at: string;
  done_at: string | null;
}

const toTodo = (r: TodoRow): Todo => ({ id: r.id, title: r.title, done: r.done === 1, createdAt: r.created_at, doneAt: r.done_at });

/**
 * Each user's to-do list per project, in the hub database. Someone else's to-do is "not found":
 * every query is scoped to the user asking.
 */
export class TodoStore {
  constructor(private readonly db: JarvisDb) {}

  /** Open first (oldest first, as written down), then done (latest first). */
  list(userId: string, workspaceId: string): Todo[] {
    const rows = this.db.all<TodoRow>("SELECT * FROM todos WHERE user_id = ? AND workspace_id = ?", userId, workspaceId).map(toTodo);
    const open = rows.filter((t) => !t.done).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const done = rows.filter((t) => t.done).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
    return [...open, ...done];
  }

  add(userId: string, workspaceId: string, title: string): Todo {
    const n = this.db.one<{ n: number }>("SELECT COUNT(*) AS n FROM todos WHERE user_id = ? AND workspace_id = ?", userId, workspaceId)?.n ?? 0;
    if (n >= TODOS_MAX) throw new ServiceError(409, ProblemCode.conflict, "Too many to-dos", `Keep it under ${TODOS_MAX}: remove done ones first.`);
    const todo: Todo = { id: newId("todo"), title, done: false, createdAt: new Date().toISOString(), doneAt: null };
    this.db.run("INSERT INTO todos (id, user_id, workspace_id, title, done, created_at, done_at) VALUES (?, ?, ?, ?, 0, ?, NULL)", todo.id, userId, workspaceId, title, todo.createdAt);
    return todo;
  }

  private mine(userId: string, workspaceId: string, id: string): Todo {
    const row = this.db.one<TodoRow>("SELECT * FROM todos WHERE id = ? AND user_id = ? AND workspace_id = ?", id, userId, workspaceId);
    if (!row) throw new ServiceError(404, ProblemCode.notFound, "To-do not found");
    return toTodo(row);
  }

  patch(userId: string, workspaceId: string, id: string, p: PatchTodoRequest): Todo {
    const cur = this.mine(userId, workspaceId, id);
    const done = p.done ?? cur.done;
    const next: Todo = { ...cur, title: p.title ?? cur.title, done, doneAt: done ? (cur.doneAt ?? new Date().toISOString()) : null };
    this.db.run("UPDATE todos SET title = ?, done = ?, done_at = ? WHERE id = ?", next.title, next.done ? 1 : 0, next.doneAt, id);
    return next;
  }

  remove(userId: string, workspaceId: string, id: string): void {
    this.mine(userId, workspaceId, id);
    this.db.run("DELETE FROM todos WHERE id = ?", id);
  }

  /** A removed project takes everyone's list for it with it. */
  forget(workspaceId: string): void {
    this.db.run("DELETE FROM todos WHERE workspace_id = ?", workspaceId);
  }
}

/** todos.json ({workspaceId: Todo[]}) from before the database: everything goes to the legacy owner. */
registerJsonMigration({
  name: "todos",
  source: (p) => join(p.home, "todos.json"),
  run: (db, file) => {
    const all = readJson<Record<string, Todo[]>>(file, {});
    let n = 0;
    for (const [workspaceId, items] of Object.entries(all)) {
      for (const t of Array.isArray(items) ? items : []) {
        if (!t?.id || !t.title) continue;
        db.run("INSERT OR IGNORE INTO todos (id, user_id, workspace_id, title, done, created_at, done_at) VALUES (?, ?, ?, ?, ?, ?, ?)", t.id, LEGACY_OWNER, workspaceId, t.title, t.done ? 1 : 0, t.createdAt, t.doneAt ?? null);
        n++;
      }
    }
    return n;
  },
});

interface GhIssue {
  number: number;
  title: string;
  state: string;
  url: string;
  author: { login: string } | null;
  labels: Array<{ name: string; color: string }>;
  comments: Array<unknown> | number;
  updatedAt: string;
}

/**
 * A project's GitHub issues through the `gh` sign-in on this computer. The repository is the
 * one the project was cloned from, else its git origin (read over SSH for a server project).
 */
export class GithubIssues {
  private readonly repos = new Map<string, string | null>();

  constructor(
    private readonly run: Run = runProcess,
    private readonly gh: () => string | null = () => findOnPath("gh"),
  ) {}

  async repoOf(w: WorkspaceConfig): Promise<string | null> {
    if (w.repo) return w.repo;
    if (this.repos.has(w.id)) return this.repos.get(w.id)!;
    let url = "";
    try {
      const r = w.host
        ? await this.run("ssh", sshArgs(w.host, `git -C ${shQuote(w.path)} remote get-url origin`), { timeoutMs: GH_TIMEOUT_MS })
        : await this.run("git", ["-C", w.path, "remote", "get-url", "origin"], { timeoutMs: 5_000 });
      url = r.code === 0 ? r.stdout : "";
    } catch {
      url = "";
    }
    const repo = GithubRepos.repoOfRemote(url);
    this.repos.set(w.id, repo);
    return repo;
  }

  private async ghRun(args: string[]): Promise<RunResult> {
    const gh = this.gh();
    if (!gh) throw new ServiceError(409, ProblemCode.conflict, "GitHub CLI missing", "Install gh on the computer and run `gh auth login`.");
    const r = await this.run(gh, args, { timeoutMs: GH_TIMEOUT_MS });
    if (r.timedOut) throw new ServiceError(504, ProblemCode.actionFailed, "GitHub didn't answer in time");
    if (r.code !== 0) throw new ServiceError(502, ProblemCode.actionFailed, "GitHub refused it", r.stderr.trim().split("\n").filter(Boolean).pop() ?? "gh failed");
    return r;
  }

  async list(w: WorkspaceConfig, state: IssueState): Promise<IssueList> {
    const repo = await this.repoOf(w);
    if (!repo) return { status: "no-repo", repo: null, issues: [] };
    const gh = this.gh();
    if (!gh) return { status: "missing", repo, issues: [] };
    const r = await this.run(gh, ["issue", "list", "--repo", repo, "--state", state, "--limit", "100", "--json", "number,title,state,url,author,labels,comments,updatedAt"], { timeoutMs: GH_TIMEOUT_MS });
    if (r.code !== 0) {
      if (/auth login|not logged|authentication/i.test(r.stderr)) return { status: "signed-out", repo, issues: [] };
      throw new ServiceError(502, ProblemCode.actionFailed, "Couldn't load the issues", r.stderr.trim().split("\n").filter(Boolean).pop() ?? "gh failed");
    }
    const issues = (JSON.parse(r.stdout) as GhIssue[]).map(
      (x): Issue => ({
        number: x.number,
        title: x.title,
        state: x.state.toLowerCase() === "closed" ? "closed" : "open",
        url: x.url,
        author: x.author?.login ?? null,
        labels: x.labels.map((l) => ({ name: l.name, color: l.color })),
        comments: Array.isArray(x.comments) ? x.comments.length : x.comments,
        updatedAt: x.updatedAt,
      }),
    );
    return { status: "ready", repo, issues };
  }

  async create(w: WorkspaceConfig, title: string, body: string): Promise<{ number: number; url: string }> {
    const repo = await this.repoOf(w);
    if (!repo) throw new ServiceError(409, ProblemCode.conflict, "No GitHub repository", "This project has no GitHub origin.");
    const r = await this.ghRun(["issue", "create", "--repo", repo, "--title", title, "--body", body || " "]);
    const url = r.stdout.trim().split("\n").pop() ?? "";
    const number = Number(/\/issues\/(\d+)/.exec(url)?.[1] ?? 0);
    return { number, url };
  }

  async setState(w: WorkspaceConfig, number: number, state: IssueState): Promise<void> {
    const repo = await this.repoOf(w);
    if (!repo) throw new ServiceError(409, ProblemCode.conflict, "No GitHub repository");
    await this.ghRun(["issue", state === "closed" ? "close" : "reopen", String(number), "--repo", repo]);
  }
}
