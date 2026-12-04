import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import type { EventHandler, ResyncHandler } from "../live/types";
import { approvalsReducer, initialApprovals, pendingApprovals, type ApprovalsAction, type ApprovalsState } from "./reducer";

const APPROVALS_STALE_MS = 30_000;
const EXPIRY_TICK_MS = 1000;

/** Approvals live in the Query cache as reducer state, fed by snapshots and events alike. */
export function dispatchApprovals(qc: QueryClient, action: ApprovalsAction): void {
  qc.setQueryData<ApprovalsState>(queryKeys.approvals, (prev) => approvalsReducer(prev ?? initialApprovals, action));
}

export function useApprovalsState() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: queryKeys.approvals,
    queryFn: async () => {
      const list = await api.listApprovals("pending");
      const prev = qc.getQueryData<ApprovalsState>(queryKeys.approvals) ?? initialApprovals;
      return approvalsReducer(prev, { type: "snapshot", approvals: list });
    },
    staleTime: APPROVALS_STALE_MS,
  });
}

export function usePendingApprovals(taskId?: string) {
  const { data } = useApprovalsState();
  const all = data ? pendingApprovals(data) : [];
  return taskId ? all.filter((a) => a.taskId === taskId) : all;
}

/** Expire approvals client-side too, so a countdown never lies. Mount once. */
export function useApprovalExpiry(): void {
  const qc = useQueryClient();
  useEffect(() => {
    const t = setInterval(() => dispatchApprovals(qc, { type: "expire", now: Date.now() }), EXPIRY_TICK_MS);
    return () => clearInterval(t);
  }, [qc]);
}

export const approvalsEventHandler: EventHandler = (event, { qc }) => {
  if (event.type === "approval.requested" || event.type === "approval.resolved" || event.type === "task.updated") {
    dispatchApprovals(qc, { type: "event", event });
  }
};

export const approvalsResync: ResyncHandler = (qc) => void qc.invalidateQueries({ queryKey: queryKeys.approvals });
