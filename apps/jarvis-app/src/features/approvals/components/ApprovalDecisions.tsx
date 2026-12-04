import type { Approval } from "@superskill/protocol";
import { Button } from "../../../shared/ui/Button";
import { HoldButton } from "../../../shared/ui/HoldButton";
import type { Decision, ResolveApprovalMutation } from "../hooks/useResolveApproval";

/**
 * Deny / Allow, then the quieter Allow-remember, with the pressed one showing progress.
 * Emphasis follows risk: for low and medium, Allow is the primary (ink) action. For high risk
 * the safe answer is the loud one: Deny is primary and Allow is a red hold-to-confirm. High-risk
 * requests are decided one at a time (the daemon never remembers them), so no remember button.
 */
export function ApprovalDecisions({ resolve, risk }: { resolve: ResolveApprovalMutation; risk: Approval["risk"] }) {
  const busy = resolve.isPending;
  const choose = (d: Decision) => resolve.mutate(d);
  const loading = (d: Decision) => busy && resolve.variables === d;
  const high = risk === "high";
  return (
    <div className="mt-4 flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-2">
        <Button variant={high ? "primary" : "secondary"} onClick={() => choose("deny")} disabled={busy} loading={loading("deny")}>
          Deny
        </Button>
        {high ? (
          <HoldButton label="Hold to allow" armedLabel="Press again to allow" onConfirm={() => choose("allow")} disabled={busy} loading={loading("allow")} />
        ) : (
          <Button variant="primary" onClick={() => choose("allow")} disabled={busy} loading={loading("allow")}>
            Allow
          </Button>
        )}
      </div>
      {high ? null : (
        <Button variant="ghost" size="sm" className="self-center text-muted" onClick={() => choose("allow_remember")} disabled={busy} loading={loading("allow_remember")}>
          Allow for the rest of this task
        </Button>
      )}
    </div>
  );
}
