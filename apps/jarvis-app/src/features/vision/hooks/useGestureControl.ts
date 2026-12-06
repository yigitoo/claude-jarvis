import { useCallback, useRef, useState } from "react";
import { useLocation } from "wouter";
import { isAppActionId, type GestureBinding } from "@superskill/protocol";
import { appActions } from "../appActions";
import { useActions } from "../../actions/hooks/useActions";
import { useTriggerAction } from "../../actions/hooks/useTriggerAction";
import { initialHold, stepHold, type HoldState } from "../gestureHold";
import type { RecognizedFrame } from "./useGestureRecognizer";

export interface GestureView {
  gesture: string | null;
  score: number;
  progress: number;
  binding: GestureBinding | null;
}

/** Feeds recognizer frames through the hold detector and runs bound actions. */
export function useGestureControl(bindings: readonly GestureBinding[]) {
  const { data: actions } = useActions();
  const { trigger } = useTriggerAction();
  const [, navigate] = useLocation();
  const hold = useRef<HoldState>(initialHold);
  const [view, setView] = useState<GestureView>({ gesture: null, score: 0, progress: 0, binding: null });

  const onFrame = useCallback(
    (frame: RecognizedFrame) => {
      const step = stepHold(hold.current, frame, bindings);
      hold.current = step.state;
      // Show the held pose through a flickering frame, so the label doesn't blink with the model.
      const gesture = step.state.gesture ?? frame.gesture;
      setView((v) =>
        v.gesture === gesture && v.progress === step.progress && v.binding === step.binding
          ? v
          : { gesture, score: frame.score, progress: step.progress, binding: step.binding },
      );
      const fire = step.fire;
      if (fire && isAppActionId(fire.actionId)) return appActions[fire.actionId].run(navigate);
      const action = fire ? actions?.find((a) => a.id === fire.actionId) : undefined;
      if (action) trigger(action, "gesture");
    },
    [bindings, actions, trigger, navigate],
  );

  return { view, onFrame };
}
