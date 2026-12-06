import { spawnSync } from "node:child_process";
import { z } from "zod";
import { AgentIdSchema, ApprovalSchema, TaskDetailSchema, TaskModeSchema, TaskPageSchema, type Approval, type JarvisEvent, type Task, type TaskMode } from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminPath, adminRoutes } from "../../admin/contract.js";
import { remoteCommand } from "../../remote/ssh.js";
import { ReadlinePrompter, type Prompter } from "../prompt.js";
import { UsageError, type CommandHandler, type CommandContext } from "../io.js";

export const RUN_USAGE = 'usage: jarvis run "<what to do>" [--project <id|name>] [--mode ask|plan|build] [--agent <id>] [--continue <id|last>] [--on <ssh-host>] [--no-wait]';

const POLL_MS = 1000;
const FINISHED = new Set<string>(["succeeded", "failed", "cancelled"]);

export interface RunOptions {
  prompt: string;
  project: string | null;
  mode: TaskMode;
  agent: string | null;
  on: string | null;
  wait: boolean;
  /** A task id, or "last": the newest finished one. The follow-up keeps its project and agent. */
  continueFrom: string | null;
}

/** Flags anywhere; the remaining words are the prompt. */
export function parseRunArgs(args: readonly string[]): RunOptions {
  const words: string[] = [];
  const o: RunOptions = { prompt: "", project: null, mode: "ask", agent: null, on: null, wait: true, continueFrom: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const value = (): string => {
      const v = args[++i];
      if (v === undefined) throw new UsageError(RUN_USAGE);
      return v;
    };
    if (a === "--project" || a === "-p") o.project = value();
    else if (a === "--mode" || a === "-m") {
      const m = TaskModeSchema.safeParse(value());
      if (!m.success) throw new UsageError("--mode is ask, plan or build");
      o.mode = m.data;
    } else if (a === "--agent") o.agent = AgentIdSchema.parse(value());
    else if (a === "--on") o.on = value();
    else if (a === "--no-wait") o.wait = false;
    else if (a === "--continue" || a === "-c") o.continueFrom = value();
    else if (a.startsWith("--")) throw new UsageError(RUN_USAGE);
    else words.push(a);
  }
  o.prompt = words.join(" ").trim();
  if (!o.prompt) throw new UsageError(RUN_USAGE);
  return o;
}

/** The same command for the server's own jarvis, every argument quoted. */
export function remoteRunArgv(o: RunOptions): string[] {
  return [
    "jarvis",
    "run",
    o.prompt,
    "--mode",
    o.mode,
    ...(o.project ? ["--project", o.project] : []),
    ...(o.agent ? ["--agent", o.agent] : []),
    ...(o.continueFrom ? ["--continue", o.continueFrom] : []),
    ...(o.wait ? [] : ["--no-wait"]),
  ];
}

/**
 * `jarvis run --on host`: ssh to your server and run the same command there, in a terminal so
 * approvals can be answered y/n. Only your SSH key gets in; the server's Jarvis stays on 127.0.0.1.
 */
function runRemote(o: RunOptions, io: CommandContext["io"]): number {
  if (o.on!.startsWith("-")) throw new UsageError("--on takes an SSH host");
  const cmd = remoteCommand("~", remoteRunArgv(o));
  const tty = process.stdin.isTTY ? ["-t"] : [];
  const r = spawnSync("ssh", [...tty, "-o", "ServerAliveInterval=30", "--", o.on!, cmd], { stdio: "inherit" });
  if (r.error) {
    io.err(`Couldn't start ssh: ${r.error.message}`);
    return 1;
  }
  return r.status ?? 1;
}

function line(e: JarvisEvent): string | null {
  if (e.type === "task.tool") return `  · ${e.summary}`;
  if (e.type === "task.tool_result" && !e.ok) return `    ✗ ${e.summary}`;
  return null;
}

function describe(a: Approval): string[] {
  const out = [``, `  ${a.risk.toUpperCase()} risk · ${a.summary}`];
  if (a.reason) out.push(`  ${a.reason}`);
  if (a.tool === "mcp__jarvis__send_email") {
    const i = a.input as Record<string, unknown>;
    out.push(`  To: ${String(i.to)}`, `  Subject: ${String(i.subject)}`, "", ...String(i.body ?? "").split("\n").map((l) => `    ${l}`), "");
  }
  return out;
}

/** The task `--continue` names: an id, or "last" for the newest finished one. */
async function continuedTask(admin: AdminClient, from: string): Promise<Task | null> {
  if (from !== "last") return (await admin.request("GET", adminPath(adminRoutes.task, from), TaskDetailSchema)).task;
  const page = await admin.request("GET", `${adminRoutes.createTask}?limit=50`, TaskPageSchema);
  return page.items.filter((t) => FINISHED.has(t.status)).reduce<Task | null>((a, t) => (!a || t.createdAt > a.createdAt ? t : a), null);
}

/** Starts a task on the local daemon and follows it; approvals are asked here (or left to the phone). */
export async function runLocal(o: RunOptions, ctx: CommandContext, prompter: Prompter | null): Promise<number> {
  const { io, config } = ctx;
  const admin = new AdminClient(config.paths);
  const prev = o.continueFrom ? await continuedTask(admin, o.continueFrom) : null;
  if (o.continueFrom && !prev) {
    io.err("No finished task to continue. See: jarvis tasks");
    return 1;
  }
  const all = config.get().workspaces;
  const ws = prev ? all.find((w) => w.id === prev.workspaceId) : o.project ? all.find((w) => w.id === o.project || w.name.toLowerCase() === o.project!.toLowerCase()) : all[0];
  if (!ws) {
    io.err(prev ? "That task's project is no longer allowed. See: jarvis workspace list" : o.project ? `No project "${o.project}". See: jarvis workspace list` : "No project yet. Add one: jarvis workspace add <folder>");
    return 1;
  }
  if (prev && o.project && o.project !== ws.id && o.project.toLowerCase() !== ws.name.toLowerCase()) io.err(`Continuing in ${ws.name}, that chat's project (--project is ignored with --continue).`);
  const agent = o.agent ?? prev?.agent ?? null;
  const body = new TextEncoder().encode(JSON.stringify({ workspaceId: ws.id, prompt: o.prompt, mode: o.mode, ...(agent ? { agent } : {}), ...(prev ? { continueTaskId: prev.id } : {}), source: "text" }));
  const created = await admin.request("POST", adminRoutes.createTask, TaskDetailSchema.shape.task, { body, contentType: "application/json" });
  io.out(`Task ${created.id} · ${ws.name} · ${o.mode}`);
  if (!o.wait) return 0;

  const asked = new Set<string>();
  let shown = 0;
  let interrupted = false;
  const onInt = (): void => {
    interrupted = true;
  };
  process.once("SIGINT", onInt);
  try {
    for (;;) {
      if (interrupted) {
        await admin.request("POST", adminPath(adminRoutes.cancelTask, created.id), null).catch(() => null);
        io.err("Cancelled.");
        return 130;
      }
      const detail = await admin.request("GET", adminPath(adminRoutes.task, created.id), TaskDetailSchema);
      for (const e of detail.events.slice(shown)) {
        const l = line(e);
        if (l) io.out(l);
      }
      shown = detail.events.length;
      if (FINISHED.has(detail.task.status)) {
        if (detail.task.result) io.out(`\n${detail.task.result}`);
        if (detail.task.error) io.err(`\n${detail.task.error}`);
        return detail.task.status === "succeeded" ? 0 : 1;
      }
      const pending = (await admin.request("GET", adminRoutes.approvals, z.array(ApprovalSchema))).filter((a) => a.taskId === created.id && !asked.has(a.id));
      for (const a of pending) {
        asked.add(a.id);
        describe(a).forEach((l) => io.out(l));
        if (!prompter) {
          io.out("  Waiting for your answer on the phone…");
          continue;
        }
        const allow = await prompter.confirm("Allow this?", false);
        const decision = new TextEncoder().encode(JSON.stringify({ decision: allow ? "allow" : "deny" }));
        await admin.request("POST", adminPath(adminRoutes.resolveApproval, a.id), null, { body: decision, contentType: "application/json" }).catch(() => io.err("  Already answered elsewhere."));
      }
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  } finally {
    process.removeListener("SIGINT", onInt);
    prompter?.close();
  }
}

export const runCommand: CommandHandler = async (args, ctx) => {
  const o = parseRunArgs(args);
  if (o.on) return runRemote(o, ctx.io);
  return runLocal(o, ctx, process.stdin.isTTY ? new ReadlinePrompter() : null);
};

