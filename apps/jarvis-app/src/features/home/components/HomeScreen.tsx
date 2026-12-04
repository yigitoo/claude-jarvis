import { cx } from "../../../shared/lib/cx";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { usePendingApprovals } from "../../approvals/cache";
import { DeviceStatus, useDeviceName } from "../../computer/components/DeviceStatus";
import { useSettings } from "../../settings/store";
import { useTaskList } from "../../tasks/hooks/useTasks";
import { isActive } from "../../tasks/labels";
import { WakeIndicator } from "../../voice/components/WakeIndicator";
import { ActiveTasks } from "./ActiveTasks";
import { Greeting } from "./Greeting";
import { HomeApprovals } from "./HomeApprovals";
import { HomeComposer } from "./HomeComposer";
import { Suggestions } from "./Suggestions";

function statusLine(approvals: number, running: number): string {
  if (approvals === 1) return "One request needs your answer.";
  if (approvals > 1) return `${approvals} requests need your answer.`;
  if (running === 1) return "One task is running.";
  if (running > 1) return `${running} tasks are running.`;
  return "Ask anything, or tap the waveform and talk.";
}

/**
 * Chat home: almost nothing until something needs you. The greeting, what is waiting or
 * running, a few quick actions, and the composer docked in the thumb zone.
 */
export function HomeScreen() {
  const name = useDeviceName();
  const { workspaceId } = useSettings();
  const tasks = useTaskList(workspaceId).data?.items ?? [];
  const approvals = usePendingApprovals().length;
  const running = tasks.filter((t) => isActive(t.status)).length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader
        title={
          <span className="inline-flex items-center gap-2">
            {name}
            <DeviceStatus dotOnly />
          </span>
        }
        backHref={null}
        actions={<WakeIndicator />}
      />
      <div className="fade-edges min-h-0 flex-1 overflow-y-auto">
        <div className={cx("mx-auto flex min-h-full w-full max-w-[600px] flex-col gap-8 px-3 py-6", !approvals && "justify-center")}>
          <Greeting line={statusLine(approvals, running)} compact={approvals > 0} />
          <div className="flex flex-col gap-4">
            <HomeApprovals />
            <ActiveTasks tasks={tasks} />
            {approvals === 0 ? <Suggestions /> : null}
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
