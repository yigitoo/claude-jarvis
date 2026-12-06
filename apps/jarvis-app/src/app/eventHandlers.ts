import type { EventHandler, ResyncHandler } from "../features/live/types";
import { tasksEventHandler, tasksResync } from "../features/tasks/cache";
import { approvalsEventHandler, approvalsResync } from "../features/approvals/cache";
import { approvalHapticsHandler } from "../features/approvals/hapticsHandler";
import { artifactsEventHandler } from "../features/artifacts/cache";
import { actionsEventHandler } from "../features/actions/actionsEventHandler";
import { speakResultsHandler } from "../features/voice/speakResultsHandler";
import { voiceModeEventHandler } from "../features/voice/voiceMode";
import { desktopNotifyHandler } from "../features/desktop/notifyHandler";
import { orbHandler } from "../features/orb/orbHandler";
import { timerEventHandler } from "../features/timers/timerEventHandler";
import { queryKeys } from "../shared/api/queryKeys";

/** Every feature's reaction to live events. Adding a feature = one line here. */
export const eventHandlers: readonly EventHandler[] = [
  tasksEventHandler,
  approvalsEventHandler,
  approvalHapticsHandler,
  artifactsEventHandler,
  actionsEventHandler,
  speakResultsHandler,
  // After speakResultsHandler: a spoken result moves the pill to "replying" before the task ends it.
  voiceModeEventHandler,
  desktopNotifyHandler,
  timerEventHandler,
  orbHandler,
];

export const resyncHandlers: readonly ResyncHandler[] = [
  tasksResync,
  approvalsResync,
  (qc) => void qc.invalidateQueries({ queryKey: queryKeys.artifactsAll }),
];
