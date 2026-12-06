import type { PlanUsage, Task } from "@superskill/protocol";
import { useAllRecentTasks } from "../../tasks/hooks/useTasks";

export type LatestPlanUsage = { plan: PlanUsage; at: string };

/** The plan's limits from the newest of these tasks that reported them, or null. */
export function latestPlanUsage(tasks: readonly Task[]): LatestPlanUsage | null {
  let best: LatestPlanUsage | null = null;
  for (const t of tasks) {
    const plan = t.usage?.plan;
    if (!plan || (!plan.fiveHour && !plan.sevenDay)) continue;
    if (!best || Date.parse(t.updatedAt) > Date.parse(best.at)) best = { plan, at: t.updatedAt };
  }
  return best;
}

/**
 * The plan's rate limits as of the latest run that reported them (Claude Code on a claude.ai
 * plan): null when no recent run did (an API key, or nothing run yet).
 */
export function usePlanUsage(): LatestPlanUsage | null {
  return latestPlanUsage(useAllRecentTasks().data?.items ?? []);
}
