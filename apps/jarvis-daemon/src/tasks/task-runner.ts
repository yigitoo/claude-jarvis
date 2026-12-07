import { relative, resolve } from "node:path";
import type { Attachment, ClaudeEffort } from "@superskill/protocol";
import type { AgentAdapter, AgentEvent, AgentRunInput, CanUseTool, Usage } from "../agents/types.js";
import { TOOL_OUTPUT_MAX_CHARS, TOOL_RESULT_SUMMARY_MAX_CHARS } from "../constants.js";
import { errorMessage } from "../errors.js";
import type { EventPublisher } from "../events/bus.js";
import type { JarvisTool } from "../mcp/tool-def.js";
import { redactString } from "../security/redact.js";
import { isInside } from "../security/risk/index.js";
import { describeTool, summarizeTool } from "../security/risk/summary.js";
import { FILE_WRITE_TOOLS } from "../security/risk/tools.js";
import { oneLine } from "../util/text.js";
import type { TaskRecord } from "./task-store.js";
import { expandSlashCommand, listSkills, NATIVE_SLASH } from "../agents/skills.js";

export interface RunOutcome {
  ok: boolean;
  result: string | null;
  error: string | null;
  usage: Usage | null;
}

export interface RunContext {
  record: TaskRecord;
  adapter: AgentAdapter;
  workspacePath: string;
  /** SSH destination of a server project; null = this computer. */
  host?: string | null;
  resumeSessionId: string | null;
  systemAppend: string;
  attachments: readonly Attachment[];
  /** Text the agent reads before the prompt (Library files); not part of the task's prompt. */
  promptPrefix?: string;
  tools: readonly JarvisTool[];
  model: string | null;
  maxTurns: number;
  effort?: ClaudeEffort | null;
  browser?: boolean;
  signal: AbortSignal;
  canUseTool: CanUseTool;
}

/** Maps normalized agent events onto protocol events for one task, tracking side data. */
class TaskEventSink {
  private outcome: RunOutcome | null = null;

  constructor(
    private readonly ctx: RunContext,
    private readonly bus: EventPublisher,
  ) {}

  private get taskId(): string {
    return this.ctx.record.task.id;
  }

  handle(ev: AgentEvent): void {
    switch (ev.kind) {
      case "session":
        this.ctx.record.sessionId = ev.sessionId;
        return;
      case "text":
        this.bus.publish({ type: "task.text", taskId: this.taskId, text: redactString(ev.text) });
        return;
      case "tool":
        this.trackFile(ev.tool, ev.input);
        this.bus.publish({ type: "task.tool", taskId: this.taskId, toolUseId: ev.toolUseId, tool: ev.tool, summary: summarizeTool(ev.tool, ev.input, this.ctx.workspacePath), ...describeTool(ev.tool, ev.input, this.ctx.workspacePath) });
        return;
      case "tool_result": {
        const full = redactString(ev.summary).trim();
        const output = full.length > TOOL_OUTPUT_MAX_CHARS ? `${full.slice(0, TOOL_OUTPUT_MAX_CHARS)}\n…` : full;
        this.bus.publish({ type: "task.tool_result", taskId: this.taskId, toolUseId: ev.toolUseId, ok: ev.ok, summary: oneLine(redactString(ev.summary), TOOL_RESULT_SUMMARY_MAX_CHARS), ...(output ? { output } : {}) });
        return;
      }
      case "result":
        this.outcome = { ok: ev.ok, result: ev.text ? redactString(ev.text) : null, error: ev.ok ? null : redactString(ev.error ?? "Failed"), usage: ev.usage ?? null };
        return;
    }
  }

  private trackFile(tool: string, input: Record<string, unknown>): void {
    const fp = typeof input.file_path === "string" ? input.file_path : null;
    if (!FILE_WRITE_TOOLS.has(tool) || !fp) return;
    const abs = resolve(this.ctx.workspacePath, fp);
    const shown = isInside(this.ctx.workspacePath, abs) ? relative(this.ctx.workspacePath, abs) : abs;
    if (!this.ctx.record.filesTouched.includes(shown)) this.ctx.record.filesTouched.push(shown);
  }

  result(): RunOutcome {
    return this.outcome ?? { ok: false, result: null, error: "Agent ended without a result.", usage: null };
  }
}

/**
 * "/name args": Claude Code runs it itself; the other CLIs run headless and don't, so Jarvis
 * expands it from the agent's own skill and command folders. On a server the files aren't here.
 */
function agentPrompt(ctx: RunContext): string {
  const prompt = ctx.record.task.prompt;
  if (NATIVE_SLASH.has(ctx.adapter.id) || ctx.host || !prompt.trimStart().startsWith("/")) return prompt;
  return expandSlashCommand(prompt, listSkills(ctx.adapter.id, ctx.workspacePath));
}

function runInput(ctx: RunContext): AgentRunInput {
  const t = ctx.record.task;
  return {
    taskId: t.id,
    prompt: (ctx.promptPrefix ?? "") + agentPrompt(ctx),
    mode: t.mode,
    cwd: ctx.workspacePath,
    host: ctx.host ?? null,
    resumeSessionId: ctx.resumeSessionId,
    systemAppend: ctx.systemAppend,
    attachments: ctx.attachments,
    tools: { list: ctx.tools, ctx: { taskId: t.id, workspaceId: t.workspaceId } },
    model: ctx.model,
    maxTurns: ctx.maxTurns,
    effort: ctx.effort ?? null,
    browser: ctx.browser ?? false,
    signal: ctx.signal,
    canUseTool: ctx.canUseTool,
  };
}

/** Execute one task with its adapter; never throws. */
export async function runTask(ctx: RunContext, bus: EventPublisher): Promise<RunOutcome> {
  const sink = new TaskEventSink(ctx, bus);
  try {
    for await (const ev of ctx.adapter.run(runInput(ctx))) sink.handle(ev);
  } catch (err) {
    return { ok: false, result: null, error: redactString(errorMessage(err)), usage: null };
  }
  return sink.result();
}
