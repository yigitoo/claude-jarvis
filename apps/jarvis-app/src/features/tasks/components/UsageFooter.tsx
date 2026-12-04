import type { Task } from "@superskill/protocol";
import { duration, tokens, usd } from "../../../shared/lib/format";

/** Duration · tokens · cost, in mono tabular figures. */
export function UsageFooter({ usage }: { usage: NonNullable<Task["usage"]> }) {
  const parts: Array<[string, string]> = [];
  if (usage.durationMs !== undefined) parts.push(["Duration", duration(usage.durationMs)]);
  if (usage.inputTokens !== undefined) parts.push(["In", tokens(usage.inputTokens)]);
  if (usage.outputTokens !== undefined) parts.push(["Out", tokens(usage.outputTokens)]);
  if (usage.costUsd !== undefined) parts.push(["Cost", usd(usage.costUsd)]);
  if (parts.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs">
      {parts.map(([k, v]) => (
        <div key={k} className="flex gap-1.5">
          <dt className="text-muted">{k}</dt>
          <dd className="font-mono tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
