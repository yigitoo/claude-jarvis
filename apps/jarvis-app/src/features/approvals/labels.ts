import type { Approval } from "@superskill/protocol";

export const riskLabel: Record<Approval["risk"], string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

/** True when any approval in the list is high risk (drives the red treatment). */
export const anyHighRisk = (approvals: readonly Approval[]): boolean => approvals.some((a) => a.risk === "high");
