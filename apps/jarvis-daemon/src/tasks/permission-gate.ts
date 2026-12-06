import type { TaskMode } from "@superskill/protocol";
import type { ApprovalManager } from "../approvals/approvals.js";
import type { CanUseTool, PermissionDecision } from "../agents/types.js";
import { classify, modePolicy, type Classification } from "../security/risk/index.js";
import { findSecretFiles } from "../security/secret-scan.js";

export interface GateSettings {
  autoApproveMedium: boolean;
}

export interface GateTask {
  taskId: string;
  mode: TaskMode;
  workspacePath: string;
}

const ALLOW: PermissionDecision = { behavior: "allow" };

/**
 * Decides every tool call of a task: mode policy -> risk classifier -> remembered
 * approvals -> auto-approve rules -> phone approval. Decisions are cached per
 * tool-use id so the SDK hook and canUseTool never ask the phone twice.
 */
export class PermissionGate {
  constructor(
    private readonly approvals: ApprovalManager,
    private readonly settings: () => GateSettings,
  ) {}

  /**
   * Low: always auto. Medium: only in build mode with autoApproveMedium. High: never.
   * Full Access: everything, except the critical few (root, disks, running downloads, secrets, mail).
   */
  autoAllowed(c: Classification, mode: TaskMode): boolean {
    if (c.risk === "low") return true;
    if (mode === "full") return !c.critical;
    return c.risk === "medium" && c.autoApprovable && mode === "build" && this.settings().autoApproveMedium;
  }

  forTask(task: GateTask): CanUseTool {
    const decided = new Map<string, Promise<PermissionDecision>>();
    return (tool, input, { signal, toolUseId }) => {
      const cached = toolUseId ? decided.get(toolUseId) : undefined;
      if (cached) return cached;
      const p = this.decide(task, tool, input, signal);
      if (toolUseId) decided.set(toolUseId, p);
      return p;
    };
  }

  /**
   * Agents without per-tool approvals (CLI adapters) could read secret files unasked. Before one
   * starts in a workspace that has any, ask once with a high-risk approval (never remembered).
   * Returns null when the run may go ahead, otherwise the reason it may not.
   */
  async admitUngatedAgent(task: Pick<GateTask, "taskId" | "workspacePath">, agentName: string, signal: AbortSignal): Promise<string | null> {
    const secrets = findSecretFiles(task.workspacePath);
    if (secrets.length === 0) return null;
    const files = secrets.join(", ");
    const outcome = await this.approvals.request({
      taskId: task.taskId,
      tool: agentName,
      input: { secretFiles: secrets },
      classification: {
        risk: "high",
        summary: `Start ${agentName} in a workspace with secret files`,
        reason: `${agentName} has no per-step approvals and could read ${files} without asking`,
        autoApprovable: false,
        rememberKey: `ungated-agent#${agentName}`,
      },
      signal,
    });
    return outcome.allowed ? null : `${agentName} was not started: ${outcome.message ?? "denied"}`;
  }

  private async decide(task: GateTask, tool: string, input: Record<string, unknown>, signal: AbortSignal): Promise<PermissionDecision> {
    const policy = modePolicy(task.mode, tool, input, task.workspacePath);
    if (policy.action === "deny") return { behavior: "deny", message: policy.reason };
    const c = classify(tool, input, task.workspacePath);
    if (this.autoAllowed(c, task.mode) || this.approvals.isRemembered(task.taskId, c.rememberKey)) return ALLOW;
    const outcome = await this.approvals.request({ taskId: task.taskId, tool, input, classification: c, signal });
    return outcome.allowed ? ALLOW : { behavior: "deny", message: outcome.message };
  }
}
