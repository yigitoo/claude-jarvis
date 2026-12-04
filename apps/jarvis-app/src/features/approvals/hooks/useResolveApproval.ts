import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ResolveApprovalRequest } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { dispatchApprovals } from "../cache";

export type Decision = "allow" | "allow_remember" | "deny";

const toRequest: Record<Decision, ResolveApprovalRequest> = {
  allow: { decision: "allow", remember: false },
  allow_remember: { decision: "allow", remember: true },
  deny: { decision: "deny", remember: false },
};

export function useResolveApproval(approvalId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: Decision) => api.resolveApproval(approvalId, toRequest[d]),
    onSuccess: (approval) => dispatchApprovals(qc, { type: "resolved_locally", approval }),
  });
}

export type ResolveApprovalMutation = ReturnType<typeof useResolveApproval>;
