import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import type { Approval } from "@superskill/protocol";
import { countdown } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { useNow } from "../../../shared/hooks/useNow";
import { useResolveApproval } from "../hooks/useResolveApproval";
import { ApprovalDecisions } from "./ApprovalDecisions";
import { ApprovalInput } from "./ApprovalInput";
import { RiskTag } from "./RiskTag";

const URGENT_MS = 60_000;

/** One approval: risk, tool, what it wants to do, and the three answers. */
export function ApprovalCard({ approval, taskTitle, onNavigate }: { approval: Approval; taskTitle?: string; onNavigate?: () => void }) {
  const now = useNow();
  const resolve = useResolveApproval(approval.id);
  const left = Date.parse(approval.expiresAt) - now;

  return (
    <article
      aria-label={`${approval.tool}: ${approval.summary}`}
      className={cx("rounded-lg border bg-surface p-4", approval.risk === "high" ? "border-danger/50" : "border-line")}
    >
      <div className="flex items-center gap-2">
        <RiskTag risk={approval.risk} />
        <span className="font-mono text-xs text-muted">{approval.tool}</span>
        <span
          className={cx("ml-auto font-mono text-xs tabular-nums", left < URGENT_MS ? "text-danger-text" : "text-muted")}
          aria-label={`Expires in ${countdown(left)}`}
        >
          {countdown(left)}
        </span>
      </div>

      <p className="mt-2.5 text-base font-medium break-words">{approval.summary}</p>
      {approval.reason ? <p className="mt-1 text-sm text-muted">{approval.reason}</p> : null}
      {taskTitle ? (
        <Link href={`/t/${approval.taskId}`} onClick={onNavigate} className="mt-2 inline-flex min-h-8 items-center gap-1 text-sm text-muted hover:text-fg">
          <span className="truncate">in {taskTitle}</span>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}

      <ApprovalInput input={approval.input} />

      {resolve.isError ? (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {resolve.error.message}
        </p>
      ) : null}

      <ApprovalDecisions resolve={resolve} canRemember={approval.risk !== "high"} />
    </article>
  );
}
