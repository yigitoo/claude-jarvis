import { describe, expect, it } from "vitest";
import type { JarvisEvent } from "@superskill/protocol";
import { approval, event, task, T0 } from "../../test/fixtures";
import { approvalsReducer, initialApprovals, pendingApprovals, type ApprovalsState } from "./reducer";

const requested = (a = approval()) => event<Extract<JarvisEvent, { type: "approval.requested" }>>({ type: "approval.requested", approval: a });
const resolved = (a = approval({ status: "allowed" })) => event<Extract<JarvisEvent, { type: "approval.resolved" }>>({ type: "approval.resolved", approval: a });
const reduce = (state: ApprovalsState, ...events: JarvisEvent[]) =>
  events.reduce((s, e) => approvalsReducer(s, { type: "event", event: e }), state);

describe("approvalsReducer", () => {
  it("adds requested approvals and removes resolved ones from the pending list", () => {
    const s1 = reduce(initialApprovals, requested());
    expect(pendingApprovals(s1).map((a) => a.id)).toEqual(["ap_1"]);
    expect(pendingApprovals(reduce(s1, resolved()))).toEqual([]);
  });

  it("never lets a late 'requested' reopen a resolved approval (out of order)", () => {
    const s = reduce(initialApprovals, resolved(), requested());
    expect(s.byId.ap_1?.status).toBe("allowed");
  });

  it("keeps a local resolution when a stale snapshot still says pending", () => {
    const local = approvalsReducer(initialApprovals, { type: "resolved_locally", approval: approval({ status: "denied" }) });
    const s = approvalsReducer(local, { type: "snapshot", approvals: [approval(), approval({ id: "ap_2" })] });
    expect(s.byId.ap_1?.status).toBe("denied");
    expect(pendingApprovals(s).map((a) => a.id)).toEqual(["ap_2"]);
  });

  it("a snapshot drops approvals the server no longer lists", () => {
    const s = approvalsReducer(reduce(initialApprovals, requested()), { type: "snapshot", approvals: [] });
    expect(s.byId).toEqual({});
  });

  it("expires approvals past their deadline and is stable otherwise", () => {
    const s = reduce(initialApprovals, requested());
    expect(approvalsReducer(s, { type: "expire", now: T0 })).toBe(s);
    expect(approvalsReducer(s, { type: "expire", now: T0 + 600_000 }).byId.ap_1?.status).toBe("expired");
  });

  it("expires a task's pending approvals when the task finishes", () => {
    const s = reduce(initialApprovals, requested(), requested(approval({ id: "ap_other", taskId: "t_2" })));
    const done = reduce(s, event({ type: "task.updated", task: task({ status: "cancelled" }) }));
    expect(pendingApprovals(done).map((a) => a.id)).toEqual(["ap_other"]);
    expect(reduce(s, event({ type: "task.updated", task: task({ status: "running" }) }))).toBe(s);
  });

  it("orders pending approvals by risk, then soonest expiry", () => {
    const s = approvalsReducer(initialApprovals, {
      type: "snapshot",
      approvals: [
        approval({ id: "low", risk: "low" }),
        approval({ id: "high-late", risk: "high", expiresAt: new Date(T0 + 900_000).toISOString() }),
        approval({ id: "high-soon", risk: "high", expiresAt: new Date(T0 + 60_000).toISOString() }),
      ],
    });
    expect(pendingApprovals(s).map((a) => a.id)).toEqual(["high-soon", "high-late", "low"]);
  });
});
