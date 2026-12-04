import type { Approval, Artifact, Task } from "@superskill/protocol";
import { iso, MIN } from "./clock.ts";
import { commitsChart, reportMarkdown } from "./content.ts";
import type { MockState } from "./state.ts";

const STEP_MS = Number(process.env.MOCK_STEP_MS ?? 140);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function update(s: MockState, id: string, patch: Partial<Task>): Task {
  const rec = s.tasks.get(id);
  if (!rec) throw new Error(`no task ${id}`);
  rec.task = { ...rec.task, ...patch, updatedAt: iso() };
  s.emit({ type: "task.updated", task: rec.task });
  return rec.task;
}

const cancelled = (s: MockState, id: string) => s.tasks.get(id)?.task.status === "cancelled";

async function say(s: MockState, taskId: string, text: string) {
  for (const word of text.split(/(?<= )/)) {
    if (cancelled(s, taskId)) return;
    s.emit({ type: "task.text", taskId, text: word });
    await sleep(STEP_MS / 3);
  }
}

async function tool(s: MockState, taskId: string, name: string, summary: string, result: string) {
  const toolUseId = s.nextId("tu");
  s.emit({ type: "task.tool", taskId, toolUseId, tool: name, summary });
  await sleep(STEP_MS * 2);
  s.emit({ type: "task.tool_result", taskId, toolUseId, ok: true, summary: result });
}

function askApproval(s: MockState, taskId: string): Promise<Approval> {
  const a: Approval = {
    id: s.nextId("ap"), taskId, tool: "Bash", summary: "Run: npm test -w apps/jarvis-daemon", risk: "low",
    input: { command: "npm test -w apps/jarvis-daemon" }, createdAt: iso(), expiresAt: new Date(Date.now() + 10 * MIN).toISOString(), status: "pending",
  };
  s.approvals.set(a.id, a);
  update(s, taskId, { status: "waiting_approval" });
  s.emit({ type: "approval.requested", approval: a });
  return new Promise((resolve) => s.approvalWaiters.set(a.id, resolve));
}

async function makeReport(s: MockState, task: Task) {
  const base = { taskId: task.id, workspaceId: task.workspaceId, createdAt: iso(), placement: "panel" as const, pinned: false };
  const doc: Artifact = { ...base, id: s.nextId("ar"), title: "Engineering report (live)", kind: "markdown", version: 1, updatedAt: iso() };
  s.artifacts.set(doc.id, { artifact: doc, content: reportMarkdown.split("### Decisions")[0] });
  s.emit({ type: "artifact.updated", artifact: doc });
  await sleep(STEP_MS * 4);
  const v2 = { ...doc, version: 2, updatedAt: iso(), placement: "focus" as const };
  s.artifacts.set(doc.id, { artifact: v2, content: reportMarkdown });
  s.emit({ type: "artifact.updated", artifact: v2 });
  const chart: Artifact = { ...base, id: s.nextId("ar"), title: "Commits by area", kind: "chart", version: 1, updatedAt: iso() };
  s.artifacts.set(chart.id, { artifact: chart, content: commitsChart });
  s.emit({ type: "artifact.updated", artifact: chart });
}

/** A believable run: think, use tools, ask (build mode), maybe make a report, finish. */
export async function runTask(s: MockState, id: string): Promise<void> {
  await sleep(STEP_MS * 2);
  let task = update(s, id, { status: "running" });
  await say(s, id, `On it. Looking at ${task.mode === "ask" ? "the code to answer that" : "the workspace first"}.\n\n`);
  await tool(s, id, "Glob", "**/*.ts in apps/", "148 files");
  await tool(s, id, "Read", "apps/jarvis-daemon/src/http/routes.ts", "212 lines");
  if (task.mode === "build") {
    const decision = await askApproval(s, id);
    if (cancelled(s, id)) return;
    task = update(s, id, { status: "running" });
    await say(s, id, decision.status === "allowed" ? "Tests pass. " : "Skipped the test run as you asked. ");
  }
  if (/report|rapor|chart|grafik/i.test(task.prompt)) await makeReport(s, task);
  if (cancelled(s, id)) return;
  const result = "Done. The change is small and covered by a test; details are in the timeline above.";
  await say(s, id, result);
  update(s, id, { status: "succeeded", result, usage: { inputTokens: 18_204, outputTokens: 1_377, costUsd: 0.12, durationMs: 24_800 } });
}

export function resolveApproval(s: MockState, id: string, decision: "allow" | "deny"): Approval | undefined {
  const a = s.approvals.get(id);
  if (!a) return undefined;
  const next: Approval = { ...a, status: decision === "allow" ? "allowed" : "denied" };
  s.approvals.set(id, next);
  s.emit({ type: "approval.resolved", approval: next });
  s.approvalWaiters.get(id)?.(next);
  s.approvalWaiters.delete(id);
  return next;
}
