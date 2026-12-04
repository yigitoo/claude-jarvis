import { useCallback } from "react";
import type { Action } from "@superskill/protocol";
import { pendingConfirm } from "../confirmStore";
import { useRunAction, type ActionVia } from "./useActions";

/** Run now, or ask first when the computer marked the action `confirm`. */
export function useTriggerAction() {
  const run = useRunAction();
  const trigger = useCallback(
    (action: Action, via: ActionVia) => {
      if (action.confirm) pendingConfirm.set({ action, via });
      else run.mutate({ action, via });
    },
    [run],
  );
  return { trigger, run };
}
