import { ShieldAlert } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { IconButton } from "../../../shared/ui/IconButton";
import { usePendingApprovals } from "../cache";
import { anyHighRisk } from "../labels";
import { useApprovalsSheet } from "../sheetStore";

/** Header entry with a count: the signal colour while something waits, red if any is high risk. */
export function ApprovalsButton() {
  const pending = usePendingApprovals();
  const { open } = useApprovalsSheet();
  const n = pending.length;
  const high = anyHighRisk(pending);
  return (
    <IconButton label={n ? `Approvals, ${n} waiting` : "Approvals, none waiting"} onClick={open} className={n ? "text-fg" : undefined}>
      <ShieldAlert className="size-5.5 pointer-fine:size-4.5" strokeWidth={1.75} aria-hidden="true" />
      {n > 0 ? (
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-1 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-micro font-semibold tracking-normal tabular-nums ring-2 ring-bg pointer-fine:-top-1 pointer-fine:-right-1.5",
            high ? "bg-danger text-white" : "bg-signal text-signal-fg",
          )}
        >
          {n}
        </span>
      ) : null}
    </IconButton>
  );
}
