import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";

const outcome: Record<Approval["status"], string> = { pending: "Waiting", allowed: "Allowed", denied: "Denied", expired: "Expired" };

/** A past decision, as one quiet line in the thread. */
export function ResolvedApprovalLine({ approval }: { approval: Approval }) {
  return (
    <p className="flex items-baseline gap-2 font-mono text-xs">
      <span className={cx("font-medium", approval.status === "allowed" ? "text-fg" : "text-danger-text")}>{outcome[approval.status]}</span>
      <span className="text-subtle">{approval.tool}</span>
      <span className="min-w-0 truncate text-muted">{approval.summary}</span>
    </p>
  );
}
