import type { GestureBinding } from "@superskill/protocol";

/** Confidence needed to start a hold. */
export const MIN_GESTURE_SCORE = 0.6;
/** Once a hold has started, it keeps going on weaker frames: hands wobble, scores flicker. */
export const KEEP_GESTURE_SCORE = 0.4;
/** A hold survives a dropout this long (a blurred frame, "None", a flicker to another pose). */
export const GESTURE_GRACE_MS = 350;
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
  /** When the held pose was last seen; a dropout shorter than GESTURE_GRACE_MS keeps the hold. */
  lastSeen: number;
  /** The current hold already fired; the pose must change before it can fire again. */
  fired: boolean;
  lastFireAt: number;
}

export const initialHold: HoldState = { gesture: null, since: 0, lastSeen: -Infinity, fired: false, lastFireAt: -Infinity };

export interface HoldStep {
  state: HoldState;
  /** 0..1 progress of the current bound pose toward its holdMs. */
  progress: number;
  binding: GestureBinding | null;
  fire: GestureBinding | null;
}

const bindingFor = (bindings: readonly GestureBinding[], gesture: string | null) => (gesture ? (bindings.find((b) => b.gesture === gesture) ?? null) : null);

/**
 * Pure hold detector: feed one recognizer frame, get progress and (rarely) a binding to run.
 * Hysteresis (start at MIN_GESTURE_SCORE, keep at KEEP_GESTURE_SCORE) and a short grace period
 * stop single bad frames from restarting a hold, which made poses feel like they only sometimes work.
 */
export function stepHold(state: HoldState, frame: GestureFrame, bindings: readonly GestureBinding[]): HoldStep {
  const holding = state.gesture !== null && frame.t - state.lastSeen <= GESTURE_GRACE_MS;
  const sameAsHeld = holding && frame.gesture === state.gesture && frame.score >= KEEP_GESTURE_SCORE;
  const candidate = frame.score >= MIN_GESTURE_SCORE ? bindingFor(bindings, frame.gesture) : null;

  let next: HoldState;
  if (sameAsHeld) next = { ...state, lastSeen: frame.t };
  else if (candidate && candidate.gesture !== state.gesture) next = { ...state, gesture: candidate.gesture, since: frame.t, lastSeen: frame.t, fired: false };
  else if (candidate) next = { ...state, since: holding ? state.since : frame.t, lastSeen: frame.t, fired: holding && state.fired };
  else if (holding) next = state; // a dropout inside the grace period: keep the hold, don't advance lastSeen
  else next = { ...state, gesture: null, fired: false };

  const binding = bindingFor(bindings, next.gesture);
  if (!binding) return { state: next, progress: 0, binding: null, fire: null };

  const held = frame.t - next.since;
  const progress = Math.min(1, held / binding.holdMs);
  const coolingDown = frame.t - next.lastFireAt < GESTURE_COOLDOWN_MS;
  if (progress < 1 || next.fired || coolingDown) return { state: next, progress: next.fired ? 0 : progress, binding, fire: null };
  return { state: { ...next, fired: true, lastFireAt: frame.t }, progress: 1, binding, fire: binding };
}
