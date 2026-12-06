import { z } from "zod";
import { ApprovalSchema, type Approval } from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminPath, adminRoutes } from "../../admin/contract.js";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";

export const APPROVALS_USAGE = 'usage: jarvis approvals [list] | allow <id> [--remember] | deny <id> [--message "why"]';

/** "4m left", "40s left", "expired". */
export function timeLeft(expiresAt: string, now: number): string {
  const s = Math.round((Date.parse(expiresAt) - now) / 1000);
  if (s <= 0) return "expired";
  return s < 60 ? `${s}s left` : `${Math.floor(s / 60)}m left`;
}

export function parseResolveArgs(args: readonly string[]): { remember: boolean; message?: string } {
  const o: { remember: boolean; message?: string } = { remember: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--remember") o.remember = true;
    else if (a === "--message" || a === "-m") {
      const v = args[++i];
      if (!v) throw new UsageError(APPROVALS_USAGE);
      o.message = v.slice(0, 2000);
    } else throw new UsageError(APPROVALS_USAGE);
  }
  return o;
}

/** What happened, including when it was already answered elsewhere or can't be remembered. */
export function resolvedLine(a: Approval, asked: "allow" | "deny", remember: boolean): string {
  const want = asked === "allow" ? "allowed" : "denied";
  if (a.status !== want) return `Already ${a.status}: ${a.summary}`;
  const extra = remember ? (a.risk === "high" ? " (high risk: not remembered, each one asks again)" : " (and the same step for the rest of this task)") : "";
  return `${asked === "allow" ? "Allowed" : "Denied"}: ${a.summary}${extra}`;
}

const row = (a: Approval, now: number): string[] => [a.id, a.risk, timeLeft(a.expiresAt, now), a.summary.length > 70 ? `${a.summary.slice(0, 69)}…` : a.summary];

/** `jarvis approvals`: answer the steps that wait for you, from the terminal instead of the phone. */
export const approvalsCommand: CommandHandler = async (args, { io, config }) => {
  const [sub = "list", , ...rest] = args;
  const admin = new AdminClient(config.paths);
  if (!(await admin.isRunning())) throw new Error("The daemon is not running. Start it with `jarvis start`.");
  if (sub === "list") {
    const list = await admin.request("GET", adminRoutes.approvals, z.array(ApprovalSchema));
    if (list.length === 0) {
      io.out("Nothing is waiting for your approval.");
      return 0;
    }
    const now = Date.now();
    table([["ID", "RISK", "EXPIRES", "STEP"], ...list.map((a) => row(a, now))]).forEach((l) => io.out(l));
    io.out("");
    io.out("Answer one: jarvis approvals allow <id>  ·  jarvis approvals deny <id>");
    return 0;
  }
  if (sub !== "allow" && sub !== "deny") throw new UsageError(APPROVALS_USAGE);
  const id = requireArg(args, 1, APPROVALS_USAGE);
  const o = parseResolveArgs(rest);
  if (sub === "allow" && o.message) throw new UsageError("--message goes with deny: it tells the agent why.");
  if (sub === "deny" && o.remember) throw new UsageError("--remember goes with allow.");
  const body = { decision: sub, remember: o.remember, ...(o.message ? { message: o.message } : {}) };
  const a = await admin.request("POST", adminPath(adminRoutes.resolveApproval, id), ApprovalSchema, { body: new TextEncoder().encode(JSON.stringify(body)), contentType: "application/json" });
  io.out(resolvedLine(a, sub, o.remember));
  return 0;
};
