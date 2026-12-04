import { useMemo } from "react";
import { useNow } from "../../../shared/hooks/useNow";
import { DotMark } from "../../../shared/ui/DotMark";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { usePendingApprovals } from "../../approvals/cache";
import { DeviceStatus, useDeviceName } from "../../computer/components/DeviceStatus";
import { useSettings } from "../../settings/store";
import { useTaskList } from "../../tasks/hooks/useTasks";
import { WakeIndicator } from "../../voice/components/WakeIndicator";
import { dateHeadline, groupToday, stateLine } from "../today";
import { HomeApprovals } from "./HomeApprovals";
import { HomeComposer } from "./HomeComposer";
import { Suggestions } from "./Suggestions";
import { TaskGroup } from "./TaskGroup";

const TICK_MS = 30_000;
/** Quick actions fill the screen only while there is little else to show. */
const QUIET_BELOW = 2;

/**
 * An operations home, not a greeting: the date and what is going on as the headline, then
 * the work grouped by who acts next (you, Jarvis, nobody), each with a count. One column on
 * phones, two on desktop. The composer stays docked in the thumb zone.
 */
export function HomeScreen() {
  const name = useDeviceName();
  const now = useNow(TICK_MS);
  const { workspaceId } = useSettings();
  const tasks = useTaskList(workspaceId).data?.items;
  const approvals = usePendingApprovals();
  const today = useMemo(
    () => groupToday(tasks ?? [], approvals.length, new Set(approvals.map((a) => a.taskId)), now),
    [tasks, approvals, now],
  );
  const live = today.needsCount + today.working.length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader
        title={
          <span className="inline-flex items-center gap-2 wide:sr-only">
            {name}
            <DeviceStatus dotOnly />
          </span>
        }
        backHref={null}
        actions={<WakeIndicator />}
      />
      <div className="fade-edges min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-6 px-3 pt-3 pb-8 wide:max-w-[1120px] wide:gap-8 wide:px-8 wide:pt-2">
          <header className="flex items-start gap-3.5 px-3">
            <DotMark className="mt-1 size-8 shrink-0 wide:mt-2 wide:size-9" live={today.working.length > 0} />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold wide:text-display">{dateHeadline(now)}</h2>
              <p role="status" className="mt-1 text-sm text-muted tabular-nums">
                {stateLine(today)}
              </p>
            </div>
          </header>
          <div className="grid items-start gap-6 wide:grid-cols-2 wide:gap-8">
            <div className="flex min-w-0 flex-col gap-6">
              <HomeApprovals tasks={today.needsYou} count={today.needsCount} now={now} />
              <TaskGroup id="working" title="Jarvis is working" tasks={today.working} now={now} />
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <TaskGroup id="done-today" title="Done today" tasks={today.doneToday} now={now} />
              {live < QUIET_BELOW ? <Suggestions /> : null}
            </div>
          </div>
        </div>
      </div>
      <div className="shrink-0 px-3 pb-2 wide:pb-5">
        <div className="mx-auto w-full max-w-[640px]">
          <HomeComposer />
        </div>
      </div>
    </div>
  );
}
