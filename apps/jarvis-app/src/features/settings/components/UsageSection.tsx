import { usePlanUsage } from "../../hud/hooks/usePlanUsage";
import { PlanUsageMeters } from "../../usage/PlanUsageMeters";
import { SettingsGroup } from "./SettingsGroup";

/** How much of the Claude plan is used: the session and weekly windows, with when each resets. */
export function UsageSection() {
  const usage = usePlanUsage();
  return (
    <SettingsGroup title="Usage">
      <div className="py-4">
        {usage ? (
          <PlanUsageMeters />
        ) : (
          <p className="text-sm text-muted">No limits to show yet. They appear after a chat runs with Claude Code on a claude.ai plan. An API key has no plan limits.</p>
        )}
      </div>
      <p className="py-3 text-xs text-subtle">Updated after each run. Each chat also shows what it used under its reply.</p>
    </SettingsGroup>
  );
}
