import type { Action } from "@superskill/protocol";
import { Loader } from "../../../shared/ui/Loader";
import { actionIcon, actionKindLabel, distinctPhrase } from "../labels";

/** One computer action as a plain row: icon, name, its spoken phrase. Tap runs it. */
export function ActionRow({ action, onRun, busy, detail }: { action: Action; onRun: () => void; busy: boolean; detail?: boolean }) {
  const Icon = actionIcon[action.kind];
  const phrase = distinctPhrase(action);
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={busy}
      className="pressable flex min-h-12 w-full items-center gap-3.5 rounded-md px-3 text-left hover:bg-surface-2 disabled:opacity-60 pointer-fine:min-h-11"
    >
      {busy ? <Loader className="size-4.5 text-signal" /> : <Icon className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base">{action.name}</span>
        {detail ? (
          <span className="truncate text-xs text-muted">
            {actionKindLabel[action.kind]}
            {action.confirm ? " · asks first" : ""}
          </span>
        ) : null}
      </span>
      {phrase ? <span className="max-w-[45%] truncate text-xs text-subtle">“{phrase}”</span> : null}
    </button>
  );
}
