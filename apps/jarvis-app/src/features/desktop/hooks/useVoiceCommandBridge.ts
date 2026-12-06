import { isStopCommand } from "../../voice/stopWords";
import { stopSpeaking } from "../../voice/speech";
import { useEffect, useRef } from "react";
import { newIdempotencyKey } from "../../../shared/api";
import { ApiError } from "../../../shared/api/errors";
import { desktopBridge } from "../../../shared/lib/desktopShell";
import { useVoiceCommandRouter } from "../../actions/hooks/useVoiceCommandRouter";
import { getSettings } from "../../settings/store";
import { useCreateTask } from "../../tasks/hooks/useTasks";
import { dispatchVoice } from "../../voice/voiceMode";

/**
 * Main window: text spoken through the desktop talk key (the pill window recorded and
 * transcribed it). It runs like "Jarvis, <command>": a matching action, else a voice task in the
 * current workspace. Voice mode here takes the pill over at once ("transcribing" until the task
 * is accepted), so the thinking pill, the spoken reply and done follow as for any spoken request.
 * It doesn't navigate: the main window may be hidden, and the user asked from elsewhere.
 */
export function useVoiceCommandBridge() {
  const routeVoice = useVoiceCommandRouter();
  const create = useCreateTask();
  const latest = useRef({ routeVoice, create });
  latest.current = { routeVoice, create };

  useEffect(
    () =>
      desktopBridge()?.on("voice-command", ({ text }) => {
        const { routeVoice: route, create: mutation } = latest.current;
        // The talk key while Jarvis is talking: "sus" / "stop" just silences it.
        if (isStopCommand(text)) {
          stopSpeaking();
          return dispatchVoice({ type: "listen-end" });
        }
        dispatchVoice({ type: "transcribe-start" });
        if (route(text)) return dispatchVoice({ type: "listen-end" });
        const settings = getSettings();
        if (!settings.workspaceId) return dispatchVoice({ type: "fail", message: "Pick a project first" });
        const req = { workspaceId: settings.workspaceId, prompt: text, mode: settings.mode, source: "voice" as const, agent: settings.agent ?? undefined };
        mutation.mutate(
          { req, idempotencyKey: newIdempotencyKey() },
          { onError: (e) => dispatchVoice({ type: "fail", message: e instanceof ApiError ? e.message : "Couldn't send that to Jarvis" }) },
        );
      }),
    [],
  );
}
