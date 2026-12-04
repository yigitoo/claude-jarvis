import { useState } from "react";
import { Check, X } from "lucide-react";
import type { LogItem } from "../taskLog";
import { Spinner } from "../../../shared/ui/Spinner";

type ToolItem = Extract<LogItem, { kind: "tool" }>;
const COLLAPSE_AFTER = 4;
const SHOW_WHEN_COLLAPSED = 3;

function ToolLine({ item }: { item: ToolItem }) {
  const r = item.result;
  return (
    <li className="flex min-h-7 items-start gap-2.5 py-1">
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
        {r === null ? <Spinner className="size-3.5 text-signal-text" /> : r.ok ? <Check className="size-3.5 text-subtle" /> : <X className="size-3.5 text-danger-text" />}
      </span>
      <span className="min-w-0 flex-1 font-mono text-xs leading-5">
        <span className="text-fg">{item.tool}</span> <span className="break-words text-muted">{item.summary}</span>
        {r && !r.ok ? <span className="block break-words text-danger-text">{r.summary}</span> : null}
        <span className="sr-only">{r === null ? "running" : r.ok ? "done" : "failed"}</span>
      </span>
    </li>
  );
}

/** Consecutive tool calls as one compact timeline; long runs collapse to the latest few. */
export function ToolGroup({ items }: { items: ToolItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = items.length > COLLAPSE_AFTER;
  const hidden = collapsible && !expanded ? items.length - SHOW_WHEN_COLLAPSED : 0;
  return (
    <div className="border-l border-line pl-3">
      {hidden > 0 ? (
        <button type="button" onClick={() => setExpanded(true)} className="min-h-8 text-xs text-muted hover:text-fg">
          {hidden} earlier steps
        </button>
      ) : null}
      <ul aria-label="Tool calls">
        {items.slice(hidden).map((t) => (
          <ToolLine key={t.key} item={t} />
        ))}
      </ul>
    </div>
  );
}
