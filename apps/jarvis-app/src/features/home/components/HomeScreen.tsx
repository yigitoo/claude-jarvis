import { Button } from "../../../shared/ui/Button";
import { useMemo } from "react";
import { useNow } from "../../../shared/hooks/useNow";
import { JarvisMark } from "../../../shared/ui/JarvisMark";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { usePendingApprovals } from "../../approvals/cache";
import { DeviceStatus } from "../../computer/components/DeviceStatus";
import { useSettings } from "../../settings/store";
import { useTaskList } from "../../tasks/hooks/useTasks";
import { WakeIndicator } from "../../voice/components/WakeIndicator";
import { dateHeadline, groupToday, stateLine } from "../today";
import { HomeApprovals } from "./HomeApprovals";
import { HomeComposer } from "./HomeComposer";
import { Suggestions } from "./Suggestions";
import { Starters } from "./Starters";
import { useActions } from "../../actions/hooks/useActions";
import { TaskGroup } from "./TaskGroup";
import { TodayGlance } from "./TodayGlance";

const TICK_MS = 30_000;
/** Quick actions fill the screen only while there is little else to show. */
const QUIET_BELOW = 2;
/** Done today shows this many, then "Load more". */
const DONE_PAGE = 7;

/**
 * An operations home, not a greeting: the date and what is going on as the headline, then
 * the work grouped by who acts next (you, Jarvis, nobody), each with a count. One centred column,
 * the same width as the composer, so the eye runs straight down to it. The composer stays docked in the thumb zone.
 */
export function HomeScreen() {
  const now = useNow(TICK_MS);
  const { workspaceId } = useSettings();
  const list = useTaskList(workspaceId);
  const tasks = list.data?.items;
  const loading = list.isPending;
  const approvals = usePendingApprovals();
  const today = useMemo(
    () => groupToday(tasks ?? [], approvals.length, new Set(approvals.map((a) => a.taskId)), now),
    [tasks, approvals, now],
  );
  const live = today.needsCount + today.working.length;
  const hasActions = (useActions().data?.length ?? 0) > 0;

  return (
    // Home's header only carries the wake indicator on wide screens: keep it short so the date sits high.
    <div className="flex h-full min-h-0 flex-col wide:[&>header]:min-h-0 wide:[&>header]:pt-3 shell:[&>header]:min-h-[var(--titlebar-h)] shell:[&>header]:pt-3">
      <ScreenHeader
        title={
          <span className="inline-flex items-center gap-2 wide:sr-only">
            Jarvis
            <DeviceStatus dotOnly />
          </span>
        }
        backHref={null}
        actions={<WakeIndicator />}
      />
      <div className="fade-edges min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-7 px-3 pt-3 pb-10 wide:gap-9 wide:pt-2 wide:pb-14">
          <header className="flex items-center gap-3.5 px-3">
            <JarvisMark className="size-8 shrink-0 wide:size-9" live={today.working.length > 0} />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-semibold tracking-tight wide:text-2xl">{dateHeadline(now)}</h2>
              {loading ? (
                <Skeleton className="mt-1.5 h-4 w-40" />
              ) : (
                <p role="status" className="mt-0.5 text-sm text-muted tabular-nums">
                  {stateLine(today)}
                </p>
              )}
            </div>
            <TodayGlance />
          </header>
          {list.isError ? <Notice tone="danger" title="Couldn't load your chats" action={<Button size="sm" onClick={() => void list.refetch()}>Try again</Button>}>{list.error.message}</Notice> : null}
          <HomeApprovals tasks={today.needsYou} count={today.needsCount} now={now} />
          <TaskGroup id="working" title="Jarvis is working" tasks={today.working} now={now} />
          <TaskGroup id="done-today" title="Done today" tasks={today.doneToday} now={now} pageSize={DONE_PAGE} />
          {loading ? <Skeleton className="h-28 rounded-lg" /> : live < QUIET_BELOW ? hasActions ? <Suggestions /> : <Starters /> : null}
        </div>
      </div>
      <div className="shrink-0 px-3 pt-3 pb-2 wide:pt-4 wide:pb-[max(1.75rem,4vh)]">
        <div className="mx-auto w-full max-w-[640px]">
          <HomeComposer />
        </div>
      </div>
    </div>
  );
}
