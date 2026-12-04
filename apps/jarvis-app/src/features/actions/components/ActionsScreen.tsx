import { Link } from "wouter";
import { Hand } from "lucide-react";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useActions } from "../hooks/useActions";
import { useTriggerAction } from "../hooks/useTriggerAction";
import { ActionTile } from "./ActionTile";

const SKELETON_TILES = 6;

export function ActionsScreen() {
  const actions = useActions();
  const { trigger, run } = useTriggerAction();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        title="Actions" backHref={null}
        actions={
          <Link href="/gestures" className="pressable inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-medium hover:bg-surface-2">
            <Hand className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Gestures
          </Link>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-4 wide:px-6">
          <p className="max-w-prose text-sm text-muted">
            Things your computer can do in one step. They're defined on the computer (<code className="font-mono">jarvis action add</code>); here you can run them by
            tapping, by saying their phrase, or with a gesture.
          </p>
          {actions.isError ? (
            <div className="mt-4">
              <Notice tone="danger" title="Couldn't load actions">{actions.error.message}</Notice>
            </div>
          ) : null}
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {actions.isPending
              ? Array.from({ length: SKELETON_TILES }, (_, i) => (
                  <li key={i}>
                    <Skeleton className="h-20 rounded-lg" />
                  </li>
                ))
              : actions.data?.map((a) => (
                  <li key={a.id}>
                    <ActionTile action={a} busy={run.isPending && run.variables?.action.id === a.id} onRun={() => trigger(a, "tap")} />
                  </li>
                ))}
          </ul>
          {actions.data?.length === 0 ? (
            <EmptyState title="No actions yet">
              On your computer, run <code className="font-mono">jarvis action add</code> to add one, like opening an app or a standup report.
            </EmptyState>
          ) : null}
        </div>
      </div>
    </div>
  );
}
