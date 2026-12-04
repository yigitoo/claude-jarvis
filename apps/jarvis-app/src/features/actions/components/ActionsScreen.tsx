import { Link } from "wouter";
import { Hand } from "lucide-react";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useActions } from "../hooks/useActions";
import { useTriggerAction } from "../hooks/useTriggerAction";
import { ActionRow } from "./ActionRow";

const SKELETON_ROWS = 5;

export function ActionsScreen() {
  const actions = useActions();
  const { trigger, run } = useTriggerAction();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        title="Actions"
        actions={
          <Link href="/gestures" aria-label="Gestures" className="pressable inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-surface-2 hover:text-fg pointer-fine:h-8">
            <Hand className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Gestures</span>
          </Link>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl px-3 py-3 wide:px-6">
          <p className="max-w-prose px-3 pb-3 text-sm text-muted">
            One-step things your computer can do, defined there with <code className="font-mono text-xs">jarvis action add</code>. Tap one, say its phrase, or bind a gesture.
          </p>
          {actions.isError ? <Notice tone="danger" title="Couldn't load actions">{actions.error.message}</Notice> : null}
          <ul className="flex flex-col">
            {actions.isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
                  <li key={i} className="px-3 py-2">
                    <Skeleton className="h-10" />
                  </li>
                ))
              : actions.data?.map((a) => (
                  <li key={a.id}>
                    <ActionRow action={a} detail busy={run.isPending && run.variables?.action.id === a.id} onRun={() => trigger(a, "tap")} />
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
