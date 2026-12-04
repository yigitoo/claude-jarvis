import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";

const outcome: Record<Approval["status"], string> = { pending: "Waiting", allowed: "Allowed", denied: "Denied", expired: "Expired" };

/** A past decision, as one quiet line in the timeline. */
export function ResolvedApprovalLine({ approval }: { approval: Approval }) {
  return (
    <p className="flex items-baseline gap-2 border-l border-line pl-3 text-xs">
      <span className={cx("font-medium", approval.status === "allowed" ? "text-fg" : "text-danger-text")}>{outcome[approval.status]}</span>
      <span className="font-mono text-muted">{approval.tool}</span>
      <span className="min-w-0 truncate text-muted">{approval.summary}</span>
    </p>
  );
}
