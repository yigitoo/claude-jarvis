import { useCallback, useRef, useState } from "react";
import type { GestureBinding } from "@superskill/protocol";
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
  const hold = useRef<HoldState>(initialHold);
  const [view, setView] = useState<GestureView>({ gesture: null, score: 0, progress: 0, binding: null });

  const onFrame = useCallback(
    (frame: RecognizedFrame) => {
      const step = stepHold(hold.current, frame, bindings);
      hold.current = step.state;
      setView((v) =>
        v.gesture === frame.gesture && v.progress === step.progress && v.binding === step.binding
          ? v
          : { gesture: frame.gesture, score: frame.score, progress: step.progress, binding: step.binding },
      );
      const fire = step.fire;
      const action = fire ? actions?.find((a) => a.id === fire.actionId) : undefined;
      if (action) trigger(action, "gesture");
    },
    [bindings, actions, trigger],
  );

  return { view, onFrame };
}
