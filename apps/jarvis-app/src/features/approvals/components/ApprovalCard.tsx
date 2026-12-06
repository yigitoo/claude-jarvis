import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import type { Approval } from "@superskill/protocol";
import { countdown } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { useNow } from "../../../shared/hooks/useNow";
import { useResolveApproval } from "../hooks/useResolveApproval";
import { ApprovalDecisions } from "./ApprovalDecisions";
import { ApprovalInput } from "./ApprovalInput";
import { EmailPreview } from "./EmailPreview";
import { RiskTag } from "./RiskTag";

const URGENT_MS = 60_000;

/** One approval: the most prominent card on screen. Risk, what it wants to run, the answers. */
export function ApprovalCard({ approval, taskTitle, onNavigate }: { approval: Approval; taskTitle?: string; onNavigate?: () => void }) {
  const now = useNow();
  const resolve = useResolveApproval(approval.id);
  const left = Date.parse(approval.expiresAt) - now;

  return (
    <article aria-label={`${approval.tool}: ${approval.summary}`} className="rounded-lg bg-surface p-4 shadow-card pointer-fine:p-5">
      <div className="flex items-center gap-3">
        <RiskTag risk={approval.risk} />
        <span className="font-mono text-xs text-subtle">{approval.tool}</span>
        <span
          className={cx("ml-auto font-mono text-xs tabular-nums", left < URGENT_MS ? "text-danger-text" : "text-subtle")}
        >
          <span className="sr-only">Expires in </span>
          {countdown(left)}
        </span>
      </div>

      <p className="mt-3 text-lg font-semibold break-words">{approval.summary}</p>
      {approval.reason ? <p className="mt-1 text-sm text-muted">{approval.reason}</p> : null}
      {taskTitle ? (
        <Link href={`/t/${approval.taskId}`} onClick={onNavigate} className="mt-1.5 inline-flex min-h-8 max-w-full items-center gap-1 text-xs text-muted hover:text-fg">
          <span className="truncate">in {taskTitle}</span>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}

      {approval.tool === "mcp__jarvis__send_email" ? <EmailPreview input={approval.input} /> : <ApprovalInput input={approval.input} />}

      {resolve.isError ? (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {resolve.error.message}
        </p>
      ) : null}

      <ApprovalDecisions resolve={resolve} risk={approval.risk} />
    </article>
  );
}
