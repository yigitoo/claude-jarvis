import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";

type Risk = Approval["risk"];

export const riskLabel: Record<Risk, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

export function RiskTag({ risk }: { risk: Risk }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center gap-1.5 rounded-sm px-1.5 text-xs font-medium",
        risk === "high" && "bg-danger text-white",
        risk === "medium" && "bg-warn-soft text-fg",
        risk === "low" && "bg-surface-2 text-muted",
      )}
    >
      {risk !== "high" ? (
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", risk === "medium" ? "bg-warn" : "bg-subtle")} />
      ) : null}
      {riskLabel[risk]}
    </span>
  );
}
