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

/** "Jarvis, <command>": run a matching action, otherwise start a task in the current workspace. */
export function WakeWordController() {
  const settings = useSettings();
  const routeVoice = useVoiceCommandRouter();
  const create = useCreateTask();
  const [, navigate] = useLocation();

  const onCommand = useCallback(
    (command: string) => {
      if (routeVoice(command)) return;
      const workspaceId = settings.workspaceId;
      if (!workspaceId) return toast("Pick a workspace first", "danger");
      const req = { workspaceId, prompt: command, mode: settings.mode, source: "voice" as const, agent: settings.agent ?? undefined };
      create.mutate({ req, idempotencyKey: newIdempotencyKey() }, { onSuccess: (task) => navigate(`/t/${task.id}`) });
    },
    [routeVoice, settings.workspaceId, settings.mode, settings.agent, create, navigate],
  );

  const state = useWakeWord(settings.wakeWord, speechLang(settings), onCommand);
  useEffect(() => wakeState.set(state), [state]);
  // "Jarvis" heard: the pill shows until the command is sent or the recognizer restarts.
  useListeningSignal(state === "heard");
  return null;
}
