import type { GestureBinding } from "@superskill/protocol";

/** Only act on confident detections. */
export const MIN_GESTURE_SCORE = 0.7;
/** After an action fires, ignore everything for this long. */
export const GESTURE_COOLDOWN_MS = 2000;

export interface GestureFrame {
  gesture: string | null;
  score: number;
  t: number;
}

export interface HoldState {
  gesture: string | null;
  since: number;
  /** The current hold already fired; the pose must change before it can fire again. */
  fired: boolean;
  lastFireAt: number;
}

export const initialHold: HoldState = { gesture: null, since: 0, fired: false, lastFireAt: -Infinity };

export interface HoldStep {
  state: HoldState;
  /** 0..1 progress of the current bound pose toward its holdMs. */
  progress: number;
  binding: GestureBinding | null;
  fire: GestureBinding | null;
}

/** Pure hold detector: feed one recognizer frame, get progress and (rarely) a binding to run. */
export function stepHold(state: HoldState, frame: GestureFrame, bindings: readonly GestureBinding[]): HoldStep {
  const binding = frame.score > MIN_GESTURE_SCORE ? (bindings.find((b) => b.gesture === frame.gesture) ?? null) : null;
  const gesture = binding?.gesture ?? null;
  const next: HoldState = gesture === state.gesture ? { ...state } : { ...state, gesture, since: frame.t, fired: false };
  if (!binding) return { state: next, progress: 0, binding: null, fire: null };

  const held = frame.t - next.since;
  const progress = Math.min(1, held / binding.holdMs);
  const coolingDown = frame.t - next.lastFireAt < GESTURE_COOLDOWN_MS;
  if (progress < 1 || next.fired || coolingDown) return { state: next, progress: next.fired ? 0 : progress, binding, fire: null };
  return { state: { ...next, fired: true, lastFireAt: frame.t }, progress: 1, binding, fire: binding };
}
