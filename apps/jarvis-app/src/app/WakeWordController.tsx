import { useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import { newIdempotencyKey } from "../shared/api";
import { toast } from "../shared/toast/toast";
import { speechLang, useSettings } from "../features/settings/store";
import { useWakeWord } from "../features/voice/useWakeWord";
import { wakeState } from "../features/voice/wakeStore";
import { useListeningSignal } from "../features/voice/useListeningSignal";
import { useVoiceCommandRouter } from "../features/actions/hooks/useVoiceCommandRouter";
import { useCreateTask } from "../features/tasks/hooks/useTasks";
import { useBargeIn } from "../features/voice/bargeIn";
import { isStopCommand } from "../features/voice/stopWords";
import { stopSpeaking } from "../features/voice/speech";
import { FULL_HUD_ROUTE } from "../features/hud/fullscreen";

/** "Jarvis, <command>": run a matching action, otherwise start a task in the current workspace. */
export function WakeWordController() {
  const settings = useSettings();
  const routeVoice = useVoiceCommandRouter();
  const create = useCreateTask();
  const [location, navigate] = useLocation();

  const onCommand = useCallback(
    (command: string) => {
      // "Jarvis, sus": a stop, never a task.
      if (isStopCommand(command)) return stopSpeaking();
      if (routeVoice(command)) return;
      const workspaceId = settings.workspaceId;
      if (!workspaceId) return toast("Pick a project first", "danger");
      const req = { workspaceId, prompt: command, mode: settings.mode, source: "voice" as const, agent: settings.agent ?? undefined };
      // The full-screen HUD stays put and shows the answer itself.
      const stay = location === FULL_HUD_ROUTE;
      create.mutate({ req, idempotencyKey: newIdempotencyKey() }, { onSuccess: (task) => (stay ? undefined : navigate(`/t/${task.id}`)), onError: (e) => toast("Couldn't start that", "danger", { description: e.message }) });
    },
    [routeVoice, settings.workspaceId, settings.mode, settings.agent, create, navigate, location],
  );

  const state = useWakeWord(settings.wakeWord, speechLang(settings), onCommand);
  useBargeIn(speechLang(settings));
  useEffect(() => wakeState.set(state), [state]);
  // "Jarvis" heard: the pill shows until the command is sent or the recognizer restarts.
  useListeningSignal(state === "heard");
  return null;
}
