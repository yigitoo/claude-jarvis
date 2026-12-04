import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { riskLabel } from "../labels";

type Risk = Approval["risk"];

export function RiskTag({ risk }: { risk: Risk }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center gap-1.5 rounded-sm px-1.5 text-xs font-medium",
        risk === "high" && "bg-danger text-white",
        risk === "medium" && "bg-signal-soft text-fg",
        risk === "low" && "bg-surface-2 text-muted",
      )}
    >
      {risk !== "high" ? (
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", risk === "medium" ? "bg-signal" : "bg-subtle")} />
      ) : null}
      {riskLabel[risk]}
    </span>
  );
}
