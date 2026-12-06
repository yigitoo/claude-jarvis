import { useHudSession } from "../hooks/useHudSession";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";
import { useLocation } from "wouter";
import { X } from "lucide-react";
import { bridgeCall, isHudWindow } from "../../../shared/lib/desktopShell";
import { IconButton } from "../../../shared/ui/IconButton";
import { JarvisMark } from "../../../shared/ui/JarvisMark";
import { newIdempotencyKey } from "../../../shared/api";
import { Composer } from "../../composer/components/Composer";
import { usePendingApprovals, useApprovalExpiry } from "../../approvals/cache";
import { useSettings } from "../../settings/store";
import { useCreateTask } from "../../tasks/hooks/useTasks";
import { useHudBridge } from "../../desktop/hooks/useHudBridge";
import { MainLink } from "../../desktop/components/MainLink";
import { useTransparentPage } from "../hooks/useTransparentPage";
import { VoicePillOverlay } from "../../voice/pill/VoicePillOverlay";
import { LastResult } from "./LastResult";

const HUD_DRAFT_KEY = "jarvis.draft.hud";

/** Compact command bar for the desktop app's floating window (route /hud). Esc hides it (bridge). */
export function HudScreen() {
  useTransparentPage();
  useHudBridge();
  // The desktop HUD window is hidden, not closed: one chat per time it is shown.
  useHudSession(usePageVisible());
  useApprovalExpiry();
  const settings = useSettings();
  const approvals = usePendingApprovals();
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const workspaceId = settings.workspaceId;

  return (
    <div className="flex h-dvh flex-col gap-2 p-3">
      <header data-tauri-drag-region className="flex h-8 items-center gap-2">
        <JarvisMark live bold className="size-5" />
        <span className="text-sm font-semibold">Jarvis</span>
        {approvals.length > 0 ? (
          <MainLink route="/" className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-md bg-surface-2 px-2.5 text-xs font-medium">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-signal" />
            <span className="font-mono tabular-nums">{approvals.length}</span> waiting
          </MainLink>
        ) : null}
        {isHudWindow() ? (
          <IconButton label="Hide" className={approvals.length > 0 ? "" : "ml-auto"} onClick={() => bridgeCall((b) => b.hideHud())}>
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
        ) : null}
      </header>
      <Composer
        autoFocus
        label="Ask Jarvis"
        placeholder="Ask Jarvis…"
        draftKey={HUD_DRAFT_KEY}
        disabled={!workspaceId}
        disabledReason="Open Jarvis and pick a project first"
        onSubmit={async ({ prompt, source }) => {
          if (!workspaceId) return;
          const req = { workspaceId, prompt, mode: settings.mode, source, agent: settings.agent ?? undefined };
          const task = await create.mutateAsync({ req, idempotencyKey: newIdempotencyKey() });
          // The desktop HUD stays put and shows the result below; a browser opens the task.
          if (!isHudWindow()) navigate(`/t/${task.id}`);
        }}
      />
      <LastResult workspaceId={workspaceId} />
      <VoicePillOverlay />
    </div>
  );
}
