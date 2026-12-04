import { ApprovalBanner } from "../features/approvals/components/ApprovalBanner";
import { CommandPanel } from "../features/tasks/components/CommandPanel";
import { TaskList } from "../features/tasks/components/TaskList";
import { QuickActions } from "../features/actions/components/QuickActions";
import { useSettings } from "../features/settings/store";

/** Home: what needs you, the composer, one-tap actions, recent tasks. */
export function HomeColumn() {
  const { workspaceId } = useSettings();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex flex-col gap-5 px-4 pt-1 pb-6">
        <ApprovalBanner />
        <CommandPanel />
        <QuickActions />
        <TaskList workspaceId={workspaceId} />
      </div>
    </div>
  );
}
