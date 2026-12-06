import type { Approval, Artifact, JarvisEvent } from "@superskill/protocol";

/** A task's transcript, folded from its events. */
export type LogItem =
  | { kind: "text"; key: string; text: string }
  | { kind: "tool"; key: string; toolUseId: string; tool: string; summary: string; title?: string; detail?: string; result: { ok: boolean; summary: string; output?: string } | null }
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

type ToolItem = Extract<LogItem, { kind: "tool" }>;

interface Fold {
  items: LogItem[];
  tools: Map<string, ToolItem>;
  /** Approvals and artifacts by id: later events update the item in place, keeping its position. */
  keyed: Map<string, LogItem>;
}

type Folder<T extends JarvisEvent["type"]> = (fold: Fold, e: Extract<JarvisEvent, { type: T }>) => void;

function upsert(fold: Fold, id: string, item: LogItem): void {
  const existing = fold.keyed.get(id);
  if (existing) {
    Object.assign(existing, item, { key: existing.key });
    return;
  }
  fold.keyed.set(id, item);
  fold.items.push(item);
}

const foldApproval = (f: Fold, e: { seq: number; approval: Approval }) =>
  upsert(f, `approval:${e.approval.id}`, { kind: "approval", key: `a${e.seq}`, approval: e.approval });

/** How each event type changes the log. Event types not listed don't appear in it. */
const folders: { [T in JarvisEvent["type"]]?: Folder<T> } = {
  "task.text": (f, e) => {
    const last = f.items.at(-1);
    if (last?.kind === "text") last.text += e.text;
    else f.items.push({ kind: "text", key: `t${e.seq}`, text: e.text });
  },
  "task.tool": (f, e) => {
    const item: ToolItem = { kind: "tool", key: `u${e.seq}`, toolUseId: e.toolUseId, tool: e.tool, summary: e.summary, title: e.title, detail: e.detail, result: null };
    f.tools.set(e.toolUseId, item);
    f.items.push(item);
  },
  "task.tool_result": (f, e) => {
    const tool = f.tools.get(e.toolUseId);
    if (tool) tool.result = { ok: e.ok, summary: e.summary, output: e.output };
  },
  "approval.requested": foldApproval,
  "approval.resolved": foldApproval,
  "artifact.updated": (f, e) => upsert(f, `artifact:${e.artifact.id}`, { kind: "artifact", key: `r${e.seq}`, artifact: e.artifact }),
};

/** Fold events into display items: consecutive text is joined; tool results attach to their call. */
export function buildLog(events: JarvisEvent[]): LogItem[] {
  const fold: Fold = { items: [], tools: new Map(), keyed: new Map() };
  for (const e of events) (folders[e.type] as Folder<typeof e.type> | undefined)?.(fold, e);
  return fold.items;
}

export type ToolLogItem = ToolItem;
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
