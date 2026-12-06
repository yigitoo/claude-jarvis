import { TaskDetailSchema, TaskPageSchema, TaskSchema, TaskStatusSchema, type Task, type TaskStatus } from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminPath, adminRoutes } from "../../admin/contract.js";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";

export const TASKS_USAGE = "usage: jarvis tasks [list] [--status S] [--project P] [--limit N] | show <id> | cancel <id>";

const STATUS_WORD: Record<TaskStatus, string> = {
  queued: "queued",
  running: "running",
  waiting_approval: "needs approval",
  succeeded: "done",
  failed: "failed",
  cancelled: "cancelled",
};

/** "just now", "5m ago", "3h ago", "2d ago". */
export function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  // Rounded, as the app's short times are, so both say the same.
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

export function parseListArgs(args: readonly string[]): { status?: TaskStatus; project?: string; limit: number } {
  const o: { status?: TaskStatus; project?: string; limit: number } = { limit: 15 };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const v = args[i + 1];
    if (a === "--status") {
      const s = TaskStatusSchema.safeParse(v);
      if (!s.success) throw new UsageError(`--status is one of: ${TaskStatusSchema.options.join(", ")}`);
      o.status = s.data;
      i++;
    } else if (a === "--project" || a === "-p") {
      if (!v) throw new UsageError(TASKS_USAGE);
      o.project = v;
      i++;
    } else if (a === "--limit") {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 50) throw new UsageError("--limit is a number from 1 to 50");
      o.limit = n;
      i++;
    } else throw new UsageError(TASKS_USAGE);
  }
  return o;
}

/**
 * One row per chat, as the app lists them: its newest turn (status, id to show or continue) under
 * the first turn's title, with how many turns it has. Turns whose first turn isn't on this page
 * group under the furthest one that is.
 */
export function chatRows(tasks: readonly Task[]): { task: Task; title: string; turns: number }[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rootOf = (t: Task): Task => {
    let cur = t;
    for (let i = 0; i < 50 && cur.continueTaskId && byId.has(cur.continueTaskId); i++) cur = byId.get(cur.continueTaskId)!;
    return cur;
  };
  const chats = new Map<string, { task: Task; title: string; turns: number }>();
  for (const t of tasks) {
    const root = rootOf(t);
    const c = chats.get(root.id);
    if (!c) chats.set(root.id, { task: t, title: root.title, turns: 1 });
    else {
      c.turns++;
      if (t.createdAt > c.task.createdAt) c.task = t;
    }
  }
  return [...chats.values()].sort((a, b) => (a.task.createdAt < b.task.createdAt ? 1 : -1));
}

/** The lines `jarvis tasks show` prints: what was asked, how it went, what came back. */
export function describeTask(t: Task, now: number): string[] {
  const lines = [
    t.title,
    `${STATUS_WORD[t.status]} · ${t.mode} · ${t.agent ?? "claude-code"} · started ${ago(t.createdAt, now)} · ${t.id}`,
    "",
    "Asked:",
    ...t.prompt.split("\n").map((l) => `  ${l}`),
  ];
  if (t.result) lines.push("", "Reply:", ...t.result.split("\n").map((l) => `  ${l}`));
  if (t.error) lines.push("", `Error: ${t.error}`);
  const u = t.usage;
  if (u?.durationMs !== undefined) lines.push("", `Took ${Math.round(u.durationMs / 1000)}s${u.costUsd !== undefined && !u.plan ? ` · $${u.costUsd.toFixed(2)}` : ""}`);
  return lines;
}

/** `jarvis tasks`: recent chats from the terminal; read one, or stop one that runs. */
export const tasksCommand: CommandHandler = async (args, { io, config }) => {
  const [first, ...rest] = args;
  const sub = !first || first.startsWith("-") ? "list" : first;
  const admin = new AdminClient(config.paths);
  if (!(await admin.isRunning())) throw new Error("The daemon is not running. Start it with `jarvis start`.");
  const now = Date.now();
  if (sub === "list") {
    const o = parseListArgs(first === "list" ? rest : args);
    const ws = o.project ? config.get().workspaces.find((w) => w.id === o.project || w.name.toLowerCase() === o.project!.toLowerCase()) : undefined;
    if (o.project && !ws) {
      io.err(`No project "${o.project}". See: jarvis workspace list`);
      return 1;
    }
    const qs = new URLSearchParams({ limit: String(o.limit), ...(o.status ? { status: o.status } : {}), ...(ws ? { workspaceId: ws.id } : {}) });
    const page = await admin.request("GET", `${adminRoutes.createTask}?${qs}`, TaskPageSchema);
    if (page.items.length === 0) {
      io.out(o.status ? `No ${STATUS_WORD[o.status]} tasks.` : 'No tasks yet. Start one: jarvis run "<what to do>"');
      return 0;
    }
    // The app lists one project's chats at a time; here all of them, so say whose when they differ.
    const names = new Map(config.get().workspaces.map((w) => [w.id, w.name]));
    const many = new Set(page.items.map((t) => t.workspaceId)).size > 1;
    const rows = chatRows(page.items).map((c) => [
      c.task.id,
      STATUS_WORD[c.task.status],
      ago(c.task.createdAt, now),
      ...(many ? [clip(names.get(c.task.workspaceId) ?? c.task.workspaceId, 20)] : []),
      clip(c.title, 60) + (c.turns > 1 ? ` (${c.turns} turns)` : ""),
    ]);
    table([["ID", "STATUS", "LAST TURN", ...(many ? ["PROJECT"] : []), "CHAT"], ...rows]).forEach((l) => io.out(l));
    io.out("");
    io.out('Read one: jarvis tasks show <id>  ·  continue it: jarvis run -c <id> "..."');
    return 0;
  }
  if (sub !== "show" && sub !== "cancel") throw new UsageError(TASKS_USAGE);
  const id = requireArg(args, 1, TASKS_USAGE);
  if (sub === "show") {
    const { task } = await admin.request("GET", adminPath(adminRoutes.task, id), TaskDetailSchema);
    describeTask(task, now).forEach((l) => io.out(l));
    return 0;
  }
  const t = await admin.request("POST", adminPath(adminRoutes.cancelTask, id), TaskSchema);
  io.out(`Cancelled "${t.title}".`);
  return 0;
};
