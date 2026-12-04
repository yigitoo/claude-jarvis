import type { Approval } from "@superskill/protocol";
import type { EventBus } from "./events.js";
import { newId } from "./util.js";
import { redact } from "./redact.js";
import type { Classification } from "./risk.js";

export interface ApprovalOutcome {
  allowed: boolean;
  /** Message shown to the agent on deny. */
  message?: string;
  remember: boolean;
}

interface Pending {
  approval: Approval;
  rememberKey: string;
  resolve: (o: ApprovalOutcome) => void;
  timer: NodeJS.Timeout;
}

/**
 * Approval requests relayed to the phone. Pending approvals expire (= deny)
 * after the configured timeout. Resolved approvals are kept (bounded) for listing.
 */
export class ApprovalManager {
  private pending = new Map<string, Pending>();
  private recent: Approval[] = [];
  /** taskId -> remembered keys ("same tool + pattern for the rest of the task"). */
  private remembered = new Map<string, Set<string>>();

  constructor(
    private readonly bus: EventBus,
    private readonly timeoutMs: () => number,
    private readonly onChange: (taskId: string) => void = () => {},
  ) {}

  isRemembered(taskId: string, key: string): boolean {
    return this.remembered.get(taskId)?.has(key) ?? false;
  }

  /** Create a pending approval and wait for the phone (or expiry / abort). */
  request(taskId: string, tool: string, input: Record<string, unknown>, cls: Classification, signal?: AbortSignal): Promise<ApprovalOutcome> {
    const created = Date.now();
    const approval: Approval = {
      id: newId("a"),
      taskId,
      tool,
      summary: cls.summary,
      input: redact(input),
      risk: cls.risk,
      reason: cls.reason,
      createdAt: new Date(created).toISOString(),
      expiresAt: new Date(created + this.timeoutMs()).toISOString(),
      status: "pending",
    };
    return new Promise<ApprovalOutcome>((resolve) => {
      const timer = setTimeout(() => this.finish(approval.id, "expired", { allowed: false, remember: false, message: "Approval expired (no answer from the phone within the time limit)." }), this.timeoutMs());
      timer.unref?.();
      this.pending.set(approval.id, { approval, rememberKey: cls.rememberKey, resolve, timer });
      this.bus.publish({ type: "approval.requested", approval });
      this.onChange(taskId);
      signal?.addEventListener("abort", () => this.finish(approval.id, "denied", { allowed: false, remember: false, message: "Task was cancelled." }), { once: true });
    });
  }

  /** Resolve from the phone. Returns null if unknown, the approval if it was not pending. */
  resolve(id: string, decision: "allow" | "deny", remember: boolean, message?: string): { approval: Approval; changed: boolean } | null {
    const p = this.pending.get(id);
    if (!p) {
      const done = this.recent.find((a) => a.id === id);
      return done ? { approval: done, changed: false } : null;
    }
    const allowed = decision === "allow";
    const approval = this.finish(id, allowed ? "allowed" : "denied", {
      allowed,
      remember: allowed && remember,
      message: allowed ? undefined : message?.trim() || "The user denied this action from their phone.",
    });
    return approval ? { approval, changed: true } : null;
  }

  private finish(id: string, status: Approval["status"], outcome: ApprovalOutcome): Approval | null {
    const p = this.pending.get(id);
    if (!p) return null;
    this.pending.delete(id);
    clearTimeout(p.timer);
    const approval: Approval = { ...p.approval, status };
    if (outcome.allowed && outcome.remember) {
      const set = this.remembered.get(approval.taskId) ?? new Set<string>();
      set.add(p.rememberKey);
      this.remembered.set(approval.taskId, set);
    }
    this.recent.push(approval);
    if (this.recent.length > 500) this.recent.splice(0, this.recent.length - 500);
    this.bus.publish({ type: "approval.resolved", approval });
    p.resolve(outcome);
    this.onChange(approval.taskId);
    return approval;
  }

  /** Deny everything pending for a task (cancel / shutdown). */
  cancelTask(taskId: string, message = "Task was cancelled."): void {
    for (const [id, p] of [...this.pending]) {
      if (p.approval.taskId === taskId) this.finish(id, "denied", { allowed: false, remember: false, message });
    }
  }

  forgetTask(taskId: string): void {
    this.remembered.delete(taskId);
  }

  hasPending(taskId: string): boolean {
    for (const p of this.pending.values()) if (p.approval.taskId === taskId) return true;
    return false;
  }

  list(status?: Approval["status"]): Approval[] {
    const all = [...[...this.pending.values()].map((p) => p.approval), ...this.recent];
    const filtered = status ? all.filter((a) => a.status === status) : all;
    return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  shutdown(): void {
    for (const id of [...this.pending.keys()]) this.finish(id, "denied", { allowed: false, remember: false, message: "Jarvis daemon is shutting down." });
  }

}
