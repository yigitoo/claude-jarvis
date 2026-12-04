import type { Approval } from "@superskill/protocol";

export const riskLabel: Record<Approval["risk"], string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };
