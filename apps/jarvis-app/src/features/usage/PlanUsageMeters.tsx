import { useNow } from "../../shared/hooks/useNow";
import { cx } from "../../shared/lib/cx";
import { relative } from "../../shared/lib/format";
import { usePlanUsage } from "../hud/hooks/usePlanUsage";
import { extraUsageText, meterTone, planWindows, resetLabel, type PlanWindowRow } from "./planWindows";

const barTone = { ok: "bg-signal", warn: "bg-ochre", full: "bg-danger" } as const;

/** One limit window: its name, when it resets, the percent used and a bar. */
function Meter({ row, now, dense }: { row: PlanWindowRow; now: number; dense?: boolean }) {
  const reset = resetLabel(row.resetsAt, now);
  const tone = meterTone(row.percent);
  return (
    <div className={cx("flex flex-col", dense ? "gap-1.5" : "gap-2")}>
      <div className="flex items-baseline gap-2">
        <span className={cx("min-w-0 flex-1 truncate", dense ? "text-xs text-fg/85" : "text-sm text-fg")}>{dense ? row.short : row.label}</span>
        {reset ? <span className={cx("shrink-0 text-subtle", dense ? "text-[11px]" : "text-xs")}>{reset}</span> : null}
        <span className={cx("shrink-0 font-mono tabular-nums", dense ? "text-xs" : "text-sm", tone === "ok" ? "text-fg/85" : tone === "warn" ? "text-ochre" : "text-danger-text")}>%{row.percent}</span>
      </div>
      <div
        role="meter"
        aria-label={row.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={row.percent}
        aria-valuetext={`${row.percent}% used${reset ? `, ${reset.toLowerCase()}` : ""}`}
        className={cx("overflow-hidden rounded-full bg-fg/10", dense ? "h-1" : "h-1.5")}
      >
        <div className={cx("h-full rounded-full transition-[width] duration-500 ease-out", barTone[tone])} style={{ width: `${Math.max(row.percent, row.percent > 0 ? 2 : 0)}%` }} />
      </div>
    </div>
  );
}

/**
 * The plan's limits as Claude shows them, from the newest run that reported them. Dense for the
 * sidebar; nothing there until a run has reported (an API key never does).
 */
export function PlanUsageMeters({ dense = false }: { dense?: boolean }) {
  const usage = usePlanUsage();
  const now = useNow(60_000);
  if (!usage) return null;
  // The sidebar keeps the overall windows; Settings shows every one, per model too.
  const rows = planWindows(usage.plan).filter((r) => !dense || !r.id.startsWith("model:"));
  const extra = extraUsageText(usage.plan);
  if (!rows.length) return null;
  return (
    <div className={cx("flex flex-col", dense ? "gap-2.5" : "gap-5")}>
      <p className={cx("flex items-baseline gap-2 text-subtle", dense ? "text-[11px]" : "text-xs")}>
        <span className="flex-1">Plan usage limits</span>
        {dense ? null : <span title={new Date(usage.at).toLocaleString()}>As of {relative(usage.at, now)}</span>}
      </p>
      {rows.map((r) => (
        <Meter key={r.id} row={r} now={now} dense={dense} />
      ))}
      {!dense && extra ? (
        <p className="flex items-baseline gap-2 border-t border-line pt-4 text-sm">
          <span className="flex-1 text-fg">Extra usage</span>
          <span className="font-mono text-muted tabular-nums">{extra}</span>
        </p>
      ) : null}
    </div>
  );
}
