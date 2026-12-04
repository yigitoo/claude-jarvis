import { useId, useState } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import type { Approval } from "@superskill/protocol";
import { countdown } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { useNow } from "../../../shared/hooks/useNow";
import { Button } from "../../../shared/ui/Button";
import { useResolveApproval, type Decision } from "../hooks/useResolveApproval";
import { RiskTag } from "./RiskTag";

const URGENT_MS = 60_000;

/** One approval: risk, tool, what it wants to do, and the three answers. */
export function ApprovalCard({ approval, taskTitle, onNavigate }: { approval: Approval; taskTitle?: string; onNavigate?: () => void }) {
  const now = useNow();
  const resolve = useResolveApproval(approval.id);
  const [showInput, setShowInput] = useState(false);
  const inputId = useId();
  const left = Date.parse(approval.expiresAt) - now;
  const choose = (d: Decision) => resolve.mutate(d);
  const busy = resolve.isPending;

  return (
    <article
      aria-label={`${approval.tool}: ${approval.summary}`}
      className={cx("rounded-lg border bg-surface p-4", approval.risk === "high" ? "border-danger/50" : "border-line")}
    >
      <div className="flex items-center gap-2">
        <RiskTag risk={approval.risk} />
        <span className="font-mono text-xs text-muted">{approval.tool}</span>
        <span
          className={cx("ml-auto font-mono text-xs tabular-nums", left < URGENT_MS ? "text-danger" : "text-muted")}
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

      <button
        type="button"
        aria-expanded={showInput}
        aria-controls={inputId}
        onClick={() => setShowInput((v) => !v)}
        className="mt-1 -ml-1 inline-flex min-h-9 items-center gap-1 rounded-sm px-1 text-sm text-muted hover:text-fg"
      >
        <ChevronRight className={cx("size-3.5 transition-transform duration-150", showInput && "rotate-90")} aria-hidden="true" />
        Input
      </button>
      <pre
        id={inputId}
        hidden={!showInput}
        className="mt-1 max-h-56 overflow-auto rounded-md border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap"
      >
        {JSON.stringify(approval.input, null, 2)}
      </pre>

      {resolve.isError ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {resolve.error.message}
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => choose("deny")} disabled={busy} loading={busy && resolve.variables === "deny"}>
          Deny
        </Button>
        <Button variant="primary" onClick={() => choose("allow")} disabled={busy} loading={busy && resolve.variables === "allow"}>
          Allow
        </Button>
        <Button
          variant="ghost"
          className="col-span-2 text-muted"
          onClick={() => choose("allow_remember")}
          disabled={busy}
          loading={busy && resolve.variables === "allow_remember"}
        >
          Allow for the rest of this task
        </Button>
      </div>
    </article>
  );
}
