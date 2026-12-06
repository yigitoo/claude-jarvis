import type { Approval, ResolveApprovalRequest } from "@superskill/protocol";
import { APPROVALS_KEPT } from "../constants.js";
import type { EventPublisher } from "../events/bus.js";
import type { Classification, ToolInput } from "../security/risk/index.js";
import { redact } from "../security/redact.js";
import { pushBounded } from "../util/array.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { newId, type IdGenerator } from "../util/id.js";

export interface ApprovalOutcome {
  allowed: boolean;
  /** Message shown to the agent on deny. */
  message?: string;
}

interface Pending {
  approval: Approval;
  rememberKey: string;
  settle: (o: ApprovalOutcome) => void;
  timer: NodeJS.Timeout;
}

export interface ApprovalDeps {
  bus: EventPublisher;
  timeoutMs: () => number;
  clock?: Clock;
  newId?: IdGenerator;
  /** Called whenever a task's set of pending approvals changes. */
  onChange?: (taskId: string) => void;
  /** Whose chat a task is: a user sees and answers only their own approvals. */
  ownerOf?: (taskId: string) => string | null;
}

export interface ApprovalRequest {
  taskId: string;
  tool: string;
  input: ToolInput;
  classification: Classification;
  signal?: AbortSignal;
}

export type ResolveResult = { kind: "resolved"; approval: Approval } | { kind: "not_pending"; approval: Approval } | { kind: "not_found" };

const DENY_DEFAULT = "The user denied this action from their phone.";
const EXPIRED = "Approval expired (no answer from the phone in time).";
const CANCELLED = "Task was cancelled.";

/** Tool permission requests relayed to the phone. Expiry == deny. */
export class ApprovalManager {
  private pending = new Map<string, Pending>();
  private recent: Approval[] = [];
  private remembered = new Map<string, Set<string>>();
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly deps: ApprovalDeps) {
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
  }

  isRemembered(taskId: string, key: string): boolean {
    return this.remembered.get(taskId)?.has(key) ?? false;
  }

  request(req: ApprovalRequest): Promise<ApprovalOutcome> {
    const created = this.clock.now();
    const timeout = this.deps.timeoutMs();
    const c = req.classification;
    const approval: Approval = {
      id: this.newId("a"),
      taskId: req.taskId,
      tool: req.tool,
      summary: c.summary,
      input: redact(req.input),
      risk: c.risk,
      reason: c.reason,
      createdAt: isoAt(created),
      expiresAt: isoAt(created + timeout),
      status: "pending",
    };
    return new Promise<ApprovalOutcome>((settle) => {
      const timer = setTimeout(() => this.finish(approval.id, "expired", { allowed: false, message: EXPIRED }, false), timeout);
      timer.unref();
      this.pending.set(approval.id, { approval, rememberKey: c.rememberKey, settle, timer });
      this.deps.bus.publish({ type: "approval.requested", approval });
      this.deps.onChange?.(req.taskId);
      // Already cancelled (the task stopped before asking): answer now rather than at the timeout.
      if (req.signal?.aborted) this.finish(approval.id, "denied", { allowed: false, message: CANCELLED }, false);
      else req.signal?.addEventListener("abort", () => this.finish(approval.id, "denied", { allowed: false, message: CANCELLED }, false), { once: true });
    });
  }

  /** as: the user answering; another user's approval is "not_found", as if it didn't exist. */
  private mine(a: Approval, as: string | undefined): boolean {
    return as === undefined || !this.deps.ownerOf || this.deps.ownerOf(a.taskId) === as;
  }

  resolve(id: string, body: ResolveApprovalRequest, as?: string): ResolveResult {
    const open = this.pending.get(id);
    if (!open || !this.mine(open.approval, as)) {
      const done = this.recent.find((a) => a.id === id);
      return done && this.mine(done, as) ? { kind: "not_pending", approval: done } : { kind: "not_found" };
    }
    const allowed = body.decision === "allow";
    const outcome: ApprovalOutcome = allowed ? { allowed } : { allowed, message: body.message?.trim() || DENY_DEFAULT };
    // High-risk approvals are never remembered: each one needs its own decision.
    const remember = allowed && body.remember && this.pending.get(id)?.approval.risk !== "high";
    const approval = this.finish(id, allowed ? "allowed" : "denied", outcome, remember);
    return approval ? { kind: "resolved", approval } : { kind: "not_found" };
  }

  private finish(id: string, status: Approval["status"], outcome: ApprovalOutcome, remember: boolean): Approval | null {
    const p = this.pending.get(id);
    if (!p) return null;
    this.pending.delete(id);
    clearTimeout(p.timer);
    const approval: Approval = { ...p.approval, status };
    if (remember) this.rememberKey(approval.taskId, p.rememberKey);
    pushBounded(this.recent, approval, APPROVALS_KEPT);
    this.deps.bus.publish({ type: "approval.resolved", approval });
    p.settle(outcome);
    this.deps.onChange?.(approval.taskId);
    return approval;
  }

  private rememberKey(taskId: string, key: string): void {
    const set = this.remembered.get(taskId) ?? new Set<string>();
    set.add(key);
    this.remembered.set(taskId, set);
  }

  /** Deny everything pending for a task (cancel / shutdown) and forget its remembered keys. */
  endTask(taskId: string, message = CANCELLED): void {
    for (const [id, p] of [...this.pending]) {
      if (p.approval.taskId === taskId) this.finish(id, "denied", { allowed: false, message }, false);
    }
    this.remembered.delete(taskId);
  }

  hasPending(taskId: string): boolean {
    return [...this.pending.values()].some((p) => p.approval.taskId === taskId);
  }

  list(status?: Approval["status"], as?: string): Approval[] {
    const all = [...[...this.pending.values()].map((p) => p.approval), ...this.recent].filter((a) => this.mine(a, as));
    return (status ? all.filter((a) => a.status === status) : all).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  shutdown(): void {
    for (const id of [...this.pending.keys()]) this.finish(id, "denied", { allowed: false, message: "Jarvis daemon is shutting down." }, false);
  }
}
