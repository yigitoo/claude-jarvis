import type { Approval, JarvisEvent, TaskStatus } from "@superskill/protocol";

const FINISHED: ReadonlySet<TaskStatus> = new Set(["succeeded", "failed", "cancelled"]);

/**
 * Pending approvals, keyed by id. Pure reducer so it is testable and can be fed both
 * from GET /v1/approvals snapshots and from approval.* SSE events in any order.
 */
export interface ApprovalsState {
  byId: Record<string, Approval>;
}

export type ApprovalsAction =
  | { type: "snapshot"; approvals: Approval[] }
  | { type: "event"; event: JarvisEvent }
  | { type: "resolved_locally"; approval: Approval }
  | { type: "expire"; now: number };

export const initialApprovals: ApprovalsState = { byId: {} };

function upsert(state: ApprovalsState, a: Approval): ApprovalsState {
  const prev = state.byId[a.id];
  // A resolved/expired approval never goes back to pending (events can arrive out of order
  // relative to a snapshot fetched at the same time).
  if (prev && prev.status !== "pending" && a.status === "pending") return state;
  return { byId: { ...state.byId, [a.id]: a } };
}

export function approvalsReducer(state: ApprovalsState, action: ApprovalsAction): ApprovalsState {
  switch (action.type) {
    case "snapshot": {
      const byId: Record<string, Approval> = {};
      // Keep locally known resolutions; take everything else from the server.
      for (const a of action.approvals) {
        const prev = state.byId[a.id];
        byId[a.id] = prev && prev.status !== "pending" && a.status === "pending" ? prev : a;
      }
      return { byId };
    }
    case "event": {
      const e = action.event;
      if (e.type === "approval.requested" || e.type === "approval.resolved") return upsert(state, e.approval);
      if (e.type === "task.updated" && FINISHED.has(e.task.status)) {
        // A finished task can't be waiting on anything.
        let changed = false;
        const byId = { ...state.byId };
        for (const a of Object.values(byId)) {
          if (a.taskId === e.task.id && a.status === "pending") {
            byId[a.id] = { ...a, status: "expired" };
            changed = true;
          }
        }
        return changed ? { byId } : state;
      }
      return state;
    }
    case "resolved_locally":
      return upsert(state, action.approval);
    case "expire": {
      let changed = false;
      const byId = { ...state.byId };
      for (const a of Object.values(byId)) {
        if (a.status === "pending" && Date.parse(a.expiresAt) <= action.now) {
          byId[a.id] = { ...a, status: "expired" };
          changed = true;
        }
      }
      return changed ? { byId } : state;
    }
  }
}

const riskOrder = { high: 0, medium: 1, low: 2 } as const;

/** Pending approvals, most urgent first (risk, then soonest expiry). */
export function pendingApprovals(state: ApprovalsState): Approval[] {
  return Object.values(state.byId)
    .filter((a) => a.status === "pending")
    .sort((a, b) => riskOrder[a.risk] - riskOrder[b.risk] || Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
}
