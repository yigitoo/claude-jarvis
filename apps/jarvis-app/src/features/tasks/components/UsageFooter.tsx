import type { Task } from "@superskill/protocol";
import { duration, tokens, usd } from "../../../shared/lib/format";

/** Duration · tokens · cost and what is left of the plan's limits, as a fine instrument readout in tabular mono. */
export function UsageFooter({ usage }: { usage: NonNullable<Task["usage"]> }) {
  const parts: Array<[string, string, string?]> = [];
  const plan = usage.plan;
  if (usage.durationMs !== undefined) parts.push(["Time", duration(usage.durationMs)]);
  if (usage.inputTokens !== undefined) parts.push(["In", tokens(usage.inputTokens)]);
  if (usage.outputTokens !== undefined) parts.push(["Out", tokens(usage.outputTokens)]);
  // On a claude.ai plan the run isn't billed: the figure is only what it would cost at API prices.
  if (usage.costUsd !== undefined) {
    if (plan) parts.push(["Est. cost", usd(usage.costUsd), "What this run would cost at API prices. Not billed on your Claude plan."]);
    else parts.push(["Cost", usd(usage.costUsd)]);
  }
  const left = (w: { percent: number }) => `${Math.max(0, Math.round(100 - w.percent))}% left`;
  if (plan?.fiveHour) parts.push(["5-hour", left(plan.fiveHour)]);
  if (plan?.sevenDay) parts.push(["Weekly", left(plan.sevenDay)]);
  if (parts.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3">
      {parts.map(([k, v, hint]) => (
        <div key={k} className="flex items-baseline gap-1.5" title={hint}>
          <dt className="micro-label">{k}</dt>
          <dd className="font-mono text-xs text-muted tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
