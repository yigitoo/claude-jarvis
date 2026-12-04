import type { Approval, Artifact, JarvisEvent } from "@superskill/protocol";

/** A task's transcript, folded from its events. */
export type LogItem =
  | { kind: "text"; key: string; text: string }
  | { kind: "tool"; key: string; toolUseId: string; tool: string; summary: string; result: { ok: boolean; summary: string } | null }
  | { kind: "approval"; key: string; approval: Approval }
  | { kind: "artifact"; key: string; artifact: Artifact };

/** Merge two event lists by seq (dedupe), keeping seq order. */
export function mergeEvents(a: JarvisEvent[], b: JarvisEvent[]): JarvisEvent[] {
  const bySeq = new Map<number, JarvisEvent>();
  for (const e of a) bySeq.set(e.seq, e);
  for (const e of b) bySeq.set(e.seq, e);
  return [...bySeq.values()].sort((x, y) => x.seq - y.seq);
}

export function eventTaskId(e: JarvisEvent): string | null {
  switch (e.type) {
    case "task.updated":
      return e.task.id;
    case "task.text":
    case "task.tool":
    case "task.tool_result":
      return e.taskId;
    case "approval.requested":
    case "approval.resolved":
      return e.approval.taskId;
    case "artifact.updated":
      return e.artifact.taskId;
    default:
      return null;
  }
}

/** Fold events into display items: consecutive text is joined; tool results attach to their call. */
export function buildLog(events: JarvisEvent[]): LogItem[] {
  const items: LogItem[] = [];
  const tools = new Map<string, Extract<LogItem, { kind: "tool" }>>();
  const approvals = new Map<string, Extract<LogItem, { kind: "approval" }>>();
  const artifacts = new Map<string, Extract<LogItem, { kind: "artifact" }>>();
  for (const e of events) {
    switch (e.type) {
      case "task.text": {
        const last = items[items.length - 1];
        if (last?.kind === "text") last.text += e.text;
        else items.push({ kind: "text", key: `t${e.seq}`, text: e.text });
        break;
      }
      case "task.tool": {
        const item = { kind: "tool" as const, key: `u${e.seq}`, toolUseId: e.toolUseId, tool: e.tool, summary: e.summary, result: null };
        tools.set(e.toolUseId, item);
        items.push(item);
        break;
      }
      case "task.tool_result": {
        const t = tools.get(e.toolUseId);
        if (t) t.result = { ok: e.ok, summary: e.summary };
        break;
      }
      case "approval.requested":
      case "approval.resolved": {
        const existing = approvals.get(e.approval.id);
        if (existing) existing.approval = e.approval;
        else {
          const item = { kind: "approval" as const, key: `a${e.seq}`, approval: e.approval };
          approvals.set(e.approval.id, item);
          items.push(item);
        }
        break;
      }
      case "artifact.updated": {
        const existing = artifacts.get(e.artifact.id);
        if (existing) existing.artifact = e.artifact;
        else {
          const item = { kind: "artifact" as const, key: `r${e.seq}`, artifact: e.artifact };
          artifacts.set(e.artifact.id, item);
          items.push(item);
        }
        break;
      }
      default:
        break;
    }
  }
  return items;
}

export type ToolLogItem = Extract<LogItem, { kind: "tool" }>;
export type DisplayBlock = Exclude<LogItem, ToolLogItem> | { kind: "tools"; key: string; items: ToolLogItem[] };

/** Group consecutive tool calls into one timeline block. */
export function groupLog(items: LogItem[]): DisplayBlock[] {
  const blocks: DisplayBlock[] = [];
  for (const item of items) {
    if (item.kind !== "tool") {
      blocks.push(item);
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (last?.kind === "tools") last.items.push(item);
    else blocks.push({ kind: "tools", key: `g${item.key}`, items: [item] });
  }
  return blocks;
}
