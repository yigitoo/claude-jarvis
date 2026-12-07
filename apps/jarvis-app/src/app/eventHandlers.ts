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
import { changedEventHandler } from "../features/live/changedHandler";
import { sharedEventHandler } from "../features/hub/sharedHandler";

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
  // Lists changed elsewhere on the hub (another device, the other user sharing a project).
  changedEventHandler,
  // The other user shared something (team memory, the Hub): tell this one at once.
  sharedEventHandler,
];

export const resyncHandlers: readonly ResyncHandler[] = [
  tasksResync,
  approvalsResync,
  (qc) => void qc.invalidateQueries({ queryKey: queryKeys.artifactsAll }),
  // A missed `changed` event is a list that may be stale: refetch the ones it could have touched.
  (qc) => {
    for (const queryKey of [queryKeys.workspaces, queryKeys.schedules, queryKeys.devices, ["issues"], ["brain"], ["email"], queryKeys.hubAll, queryKeys.library]) void qc.invalidateQueries({ queryKey });
  },
];
