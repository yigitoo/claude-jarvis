import { useCallback } from "react";
import { useActions } from "./useActions";
import { useTriggerAction } from "./useTriggerAction";
import { matchAction } from "../matchAction";

/** Returns a function that runs the action matching a spoken phrase; true = handled. */
export function useVoiceCommandRouter(): (transcript: string) => boolean {
  const { data: actions } = useActions();
  const { trigger } = useTriggerAction();
  return useCallback(
    (transcript: string) => {
      const action = matchAction(actions ?? [], transcript);
      if (!action) return false;
      trigger(action, "voice");
      return true;
    },
    [actions, trigger],
  );
}
