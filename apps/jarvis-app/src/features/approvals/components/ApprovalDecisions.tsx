import { Button } from "../../../shared/ui/Button";
import type { Decision, ResolveApprovalMutation } from "../hooks/useResolveApproval";

/** Deny / Allow / Allow-remember, with the pressed one showing progress. */
export function ApprovalDecisions({ resolve }: { resolve: ResolveApprovalMutation }) {
  const busy = resolve.isPending;
  const choose = (d: Decision) => resolve.mutate(d);
  const loading = (d: Decision) => busy && resolve.variables === d;
  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      <Button onClick={() => choose("deny")} disabled={busy} loading={loading("deny")}>
        Deny
      </Button>
      <Button variant="primary" onClick={() => choose("allow")} disabled={busy} loading={loading("allow")}>
        Allow
      </Button>
      <Button
        variant="ghost"
        className="col-span-2 text-muted"
        onClick={() => choose("allow_remember")}
        disabled={busy}
        loading={loading("allow_remember")}
      >
        Allow for the rest of this task
      </Button>
    </div>
  );
}
