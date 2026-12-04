import { ChevronRight } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { usePendingApprovals } from "../cache";
import { anyHighRisk } from "../labels";
import { useApprovalsSheet } from "../sheetStore";

/** The thing that needs you, at the top of home. Calm unless something is high risk. */
export function ApprovalBanner() {
  const pending = usePendingApprovals();
  const { open } = useApprovalsSheet();
  if (pending.length === 0) return null;
  const high = anyHighRisk(pending);
  const first = pending[0];
  return (
    <button
      type="button"
      onClick={open}
      className={cx(
        "pressable flex min-h-14 w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left",
        high ? "border-danger/40 bg-danger-soft" : "border-signal/40 bg-signal-soft",
      )}
    >
      <span aria-hidden="true" className={cx("size-2 shrink-0 rounded-full", high ? "bg-danger" : "bg-signal")} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">
          {pending.length === 1 ? "1 approval waiting" : `${pending.length} approvals waiting`}
        </span>
        {first ? <span className="truncate text-xs text-muted">{first.summary}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
    </button>
  );
}
