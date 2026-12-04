import type { Action } from "@superskill/protocol";
import { AppWindow, FileText, Link2, ListChecks, Music2, type LucideIcon } from "lucide-react";
import { actionKindLabel } from "../labels";

const kindIcon: Record<Action["kind"], LucideIcon> = {
  "open-app": AppWindow,
  "open-url": Link2,
  "open-path": FileText,
  task: ListChecks,
  media: Music2,
};

export function ActionTile({ action, onRun, busy }: { action: Action; onRun: () => void; busy: boolean }) {
  const Icon = kindIcon[action.kind];
  const phrase = action.phrases[0];
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={busy}
      className="pressable flex min-h-20 w-full flex-col items-start gap-2 rounded-lg border border-line bg-surface p-3 text-left hover:border-line-strong hover:bg-surface-2 disabled:opacity-60"
    >
      <span className="flex w-full items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        <span className="text-xs text-muted">{actionKindLabel[action.kind]}</span>
        {action.confirm ? <span className="ml-auto text-xs text-muted">Asks first</span> : null}
      </span>
      <span className="w-full truncate text-sm font-medium">{action.name}</span>
      {phrase ? <span className="w-full truncate text-xs text-muted">“{phrase}”</span> : null}
    </button>
  );
}
