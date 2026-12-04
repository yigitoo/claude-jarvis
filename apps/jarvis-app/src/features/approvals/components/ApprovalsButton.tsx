import { ShieldAlert } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { IconButton } from "../../../shared/ui/IconButton";
import { usePendingApprovals } from "../cache";
import { anyHighRisk } from "../labels";
import { useApprovalsSheet } from "../sheetStore";

/** Top-bar entry with a count. Neutral badge; red only when something is high risk. */
export function ApprovalsButton() {
  const pending = usePendingApprovals();
  const { open } = useApprovalsSheet();
  const n = pending.length;
  const high = anyHighRisk(pending);
  return (
    <IconButton label={n ? `Approvals, ${n} waiting` : "Approvals, none waiting"} onClick={open}>
      <ShieldAlert className="size-5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
      {n > 0 ? (
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums pointer-fine:-top-1 pointer-fine:-right-1",
            high ? "bg-danger text-white" : "bg-primary text-primary-fg",
          )}
        >
          {n}
        </span>
      ) : null}
    </IconButton>
  );
}
