import { useState } from "react";
import { Ellipsis, Plus, Trash2, Zap } from "lucide-react";
import type { Action } from "@superskill/protocol";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Button } from "../../../shared/ui/Button";
import { Menu } from "../../../shared/ui/Menu";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useActionMutations, useActions } from "../hooks/useActions";
import { useTriggerAction } from "../hooks/useTriggerAction";
import { ActionRow } from "./ActionRow";
import { ActionSheet } from "./ActionSheet";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";

const SKELETON_ROWS = 5;

function Row({ action, busy, onRun, onRemove }: { action: Action; busy: boolean; onRun: () => void; onRemove: () => void }) {
  return (
    <div className="group relative -mx-3">
      <ActionRow action={action} detail busy={busy} onRun={onRun} />
      <span className="absolute top-1/2 right-2 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <Menu
          label={`More for ${action.name}`}
          placement="down"
          items={[{ label: "Delete", icon: Trash2, tone: "danger", onSelect: onRemove }]}
          trigger={<Ellipsis className="size-4" strokeWidth={2} aria-hidden="true" />}
          triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md bg-surface-2 text-muted hover:bg-surface-3 hover:text-fg pointer-fine:size-8"
        />
      </span>
    </div>
  );
}

export function ActionsScreen() {
  const actions = useActions();
  const { trigger, run } = useTriggerAction();
  const { remove } = useActionMutations();
  const [adding, setAdding] = useState(false);
  const empty = actions.data?.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        title="Actions"
        backHref={null}
        actions={
          empty ? null : (
            <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
              <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
              New action
            </Button>
          )
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x w-full pt-2 pb-8">
          {empty ? null : <p className="max-w-prose pb-4 text-sm text-muted">One-step things your computer can do. Tap one, say its phrase, or bind a gesture in Settings.</p>}
          {actions.isError ? <Notice tone="danger" title="Couldn't load actions" action={<Button size="sm" onClick={() => void actions.refetch()}>Try again</Button>}>{actions.error.message}</Notice> : null}
          <ul className="flex flex-col">
            {actions.isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
                  <li key={i} className="py-1.5">
                    <Skeleton className="h-10" />
                  </li>
                ))
              : actions.data?.map((a) => (
                  <li key={a.id}>
                    <Row action={a} busy={run.isPending && run.variables?.action.id === a.id} onRun={() => trigger(a, "tap")} onRemove={() => deleteAfterConfirm({ title: `Delete "${a.name}"?`, description: "Its phrase and button stop working. This can't be undone." }, () => remove.mutate(a))} />
                  </li>
                ))}
          </ul>
          {empty ? (
            <EmptyState
              icon={Zap}
              title="No actions yet"
              action={
                <Button variant="primary" onClick={() => setAdding(true)}>
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  New action
                </Button>
              }
            >
              Open Spotify, pause the music or run your standup report with one tap, a phrase or a gesture.
            </EmptyState>
          ) : null}
        </div>
      </div>
      <ActionSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
