import { useWeather } from "../../hud/hooks/useWeather";
import { usePlanUsage } from "../../hud/hooks/usePlanUsage";
import { cx } from "../../../shared/lib/cx";

/**
 * Beside the date: Istanbul's weather and what is left of the plan this week, in small type.
 * Each part shows only when known (an older daemon, no network, an API key: nothing).
 */
export function TodayGlance() {
  const w = useWeather().data;
  const usage = usePlanUsage();
  const week = usage?.plan.sevenDay;
  const five = usage?.plan.fiveHour;
  if (!w && !week && !five) return null;
  const low = (five && five.percent >= 90) || (week && week.percent >= 90);
  return (
    <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
      {w ? (
        <p className="text-sm text-fg tabular-nums" title={`${w.place}: ${w.summary}`}>
          <span className="font-medium">{Math.round(w.temperatureC)}°</span> <span className="text-muted max-[400px]:hidden">{w.summary}</span>
        </p>
      ) : null}
      {week || five ? (
        <p className={cx("font-mono text-[11px] tabular-nums", low ? "text-danger-text" : "text-subtle")} title="What is left of your Claude plan, from the latest run">
          {five ? `${Math.max(0, Math.round(100 - five.percent))}% left · 5h` : null}
          {five && week ? "  " : null}
          {week ? `${Math.max(0, Math.round(100 - week.percent))}% · week` : null}
        </p>
      ) : null}
    </div>
  );
}
