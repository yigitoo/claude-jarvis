import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Mark } from "../../shared/ui/Mark";
import { Markdown } from "../../shared/ui/Markdown";
import { newIdempotencyKey } from "../../shared/api";
import { Composer } from "../composer/components/Composer";
import { usePendingApprovals, useApprovalExpiry } from "../approvals/cache";
import { useSettings } from "../settings/store";
import { useCreateTask, useTaskList } from "../tasks/hooks/useTasks";
import { StatusGlyph } from "../tasks/components/StatusGlyph";
import { statusLabel } from "../tasks/labels";

const HUD_DRAFT_KEY = "jarvis.draft.hud";

/** Transparent page so the desktop shell's native vibrancy shows through. */
function useTransparentPage() {
  useEffect(() => {
    document.documentElement.dataset.hud = "true";
    return () => {
      delete document.documentElement.dataset.hud;
    };
  }, []);
}

function LastResult({ workspaceId }: { workspaceId: string | null }) {
  const tasks = useTaskList(workspaceId);
  const last = tasks.data?.items[0];
  if (!last) return <p className="px-1 text-sm text-muted">Nothing yet. Ask something.</p>;
  return (
    <Link href={`/t/${last.id}`} className="flex min-h-0 flex-1 flex-col gap-1.5 rounded-md px-1 py-1 hover:bg-surface-2/60">
      <span className="flex items-center gap-2 text-xs text-muted">
        <StatusGlyph status={last.status} className="size-3.5" />
        <span className="truncate">{last.title}</span>
        <span className="sr-only">{statusLabel[last.status]}</span>
      </span>
      {last.result ? <Markdown source={last.result} className="min-h-0 overflow-y-auto text-sm" /> : null}
    </Link>
  );
}

/** Compact command bar for the desktop app's floating window (route /hud). */
export function HudScreen() {
  useTransparentPage();
  useApprovalExpiry();
  const settings = useSettings();
  const approvals = usePendingApprovals();
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const workspaceId = settings.workspaceId;

  return (
    <div className="flex h-dvh flex-col gap-2 p-3">
      <header data-tauri-drag-region className="flex h-8 items-center gap-2">
        <Mark className="size-5" />
        <span className="text-sm font-semibold">Jarvis</span>
        {approvals.length > 0 ? (
          <Link href="/" className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-warn/50 px-2.5 text-xs font-medium">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-warn" />
            <span className="tabular-nums">{approvals.length}</span> waiting
          </Link>
        ) : null}
      </header>
      <Composer
        compact
        autoFocus
        label="Ask Jarvis"
        placeholder="Ask Jarvis…"
        draftKey={HUD_DRAFT_KEY}
        disabled={!workspaceId}
        disabledReason="Open Jarvis and pick a workspace first"
        onSubmit={async ({ prompt, source }) => {
          if (!workspaceId) return;
          const req = { workspaceId, prompt, mode: settings.mode, source, agent: settings.agent ?? undefined };
          const task = await create.mutateAsync({ req, idempotencyKey: newIdempotencyKey() });
          navigate(`/t/${task.id}`);
        }}
      />
      <LastResult workspaceId={workspaceId} />
    </div>
  );
}
