import type { Task } from "@superskill/protocol";
import { duration, tokens, usd } from "../../../shared/lib/format";

/** Duration · tokens · cost, as a fine instrument readout in tabular mono. */
export function UsageFooter({ usage }: { usage: NonNullable<Task["usage"]> }) {
  const parts: Array<[string, string]> = [];
  if (usage.durationMs !== undefined) parts.push(["Time", duration(usage.durationMs)]);
  if (usage.inputTokens !== undefined) parts.push(["In", tokens(usage.inputTokens)]);
  if (usage.outputTokens !== undefined) parts.push(["Out", tokens(usage.outputTokens)]);
  if (usage.costUsd !== undefined) parts.push(["Cost", usd(usage.costUsd)]);
  if (parts.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3">
      {parts.map(([k, v]) => (
        <div key={k} className="flex items-baseline gap-1.5">
          <dt className="micro-label">{k}</dt>
          <dd className="font-mono text-xs text-muted tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
