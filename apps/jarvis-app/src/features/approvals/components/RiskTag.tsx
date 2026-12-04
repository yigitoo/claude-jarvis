import type { Approval } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { riskLabel } from "../labels";

type Risk = Approval["risk"];

const dot: Record<Risk, string> = { high: "bg-danger", medium: "bg-ochre", low: "bg-subtle" };

/** Risk as a small dot and a word. Red only for high risk. */
export function RiskTag({ risk }: { risk: Risk }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", risk === "high" ? "text-danger-text" : "text-muted")}>
      <span aria-hidden="true" className={cx("size-2 rounded-full", dot[risk])} />
      {riskLabel[risk]}
    </span>
  );
}
