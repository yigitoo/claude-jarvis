import { describe, expect, it } from "vitest";
import type { GestureBinding } from "@superskill/protocol";
import { GESTURE_COOLDOWN_MS, GESTURE_GRACE_MS, initialHold, stepHold, type HoldState } from "./gestureHold";

const HOLD_MS = 600;
const bindings: GestureBinding[] = [{ gesture: "Thumb_Up", actionId: "act_1", holdMs: HOLD_MS }];

function run(frames: [gesture: string | null, score: number, t: number][], start: HoldState = initialHold) {
  let state = start;
  const fired: number[] = [];
  let progress = 0;
  for (const [gesture, score, t] of frames) {
    const step = stepHold(state, { gesture, score, t }, bindings);
    state = step.state;
    progress = step.progress;
    if (step.fire) fired.push(t);
  }
  return { state, fired, progress };
}

type F = [gesture: string | null, score: number, t: number];
/** The recognizer's real cadence: a frame every ~66 ms from `from` to `to` inclusive. */
function hold(gesture: string | null, score: number, from: number, to: number, step = 66): F[] {
  const out: F[] = [];
  for (let t = from; t < to; t += step) out.push([gesture, score, t]);
  out.push([gesture, score, to]);
  return out;
}

describe("stepHold", () => {
  it("fires once after holding a bound pose for holdMs", () => {
    const { fired } = run([["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, 300], ["Thumb_Up", 0.9, 600], ["Thumb_Up", 0.9, 900]]);
    expect(fired).toEqual([HOLD_MS]);
  });

  it("reports progress toward the hold", () => {
    expect(run([["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, 300]]).progress).toBeCloseTo(0.5);
  });

  it("ignores low-confidence and unbound gestures", () => {
    expect(run([["Thumb_Up", 0.5, 0], ["Thumb_Up", 0.5, 1000]]).fired).toEqual([]);
    expect(run([["Victory", 0.95, 0], ["Victory", 0.95, 1000]]).fired).toEqual([]);
  });

  it("restarts the hold when the pose breaks for longer than the grace period", () => {
    const back = 300 + GESTURE_GRACE_MS + 50;
    const { fired } = run([["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, 300], [null, 0, 400], [null, 0, back - 10], ["Thumb_Up", 0.9, back], ["Thumb_Up", 0.9, back + 500]]);
    expect(fired).toEqual([]);
  });

  it("rides out a flickering frame or a weaker score mid-hold", () => {
    const { fired } = run([...hold("Thumb_Up", 0.9, 0, 150), [null, 0, 200], ["Victory", 0.3, 300], ...hold("Thumb_Up", 0.5, 400, 500), ...hold("Thumb_Up", 0.8, 560, 600)]);
    expect(fired).toEqual([HOLD_MS]);
  });

  it("waits out the cooldown before firing again", () => {
    const t1 = HOLD_MS;
    const { fired } = run([
      ...hold("Thumb_Up", 0.9, 0, t1),
      ...hold(null, 0, t1 + 66, t1 + GESTURE_GRACE_MS + 150),
      // Back after the grace period: a new hold, held past holdMs, but the cooldown blocks it until it ends.
      ...hold("Thumb_Up", 0.9, t1 + GESTURE_GRACE_MS + 200, t1 + GESTURE_COOLDOWN_MS + 100),
    ]);
    expect(fired).toHaveLength(2);
    expect(fired[0]).toBe(t1);
    // The first frame after the cooldown ends.
    expect(fired[1]! - t1).toBeGreaterThanOrEqual(GESTURE_COOLDOWN_MS);
    expect(fired[1]! - t1).toBeLessThan(GESTURE_COOLDOWN_MS + 70);
  });

  it("does not fire twice for one continuous hold", () => {
    const { fired } = run(hold("Thumb_Up", 0.9, 0, 3500, 50));
    expect(fired).toEqual([HOLD_MS]);
  });
});
