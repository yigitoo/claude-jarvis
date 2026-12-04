import { describe, expect, it } from "vitest";
import type { GestureBinding } from "@superskill/protocol";
import { GESTURE_COOLDOWN_MS, initialHold, stepHold, type HoldState } from "./gestureHold";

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

describe("stepHold", () => {
  it("fires once after holding a bound pose for holdMs", () => {
    const { fired } = run([["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, 300], ["Thumb_Up", 0.9, 600], ["Thumb_Up", 0.9, 900]]);
    expect(fired).toEqual([HOLD_MS]);
  });

  it("reports progress toward the hold", () => {
    expect(run([["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, 300]]).progress).toBeCloseTo(0.5);
  });

  it("ignores low-confidence and unbound gestures", () => {
    expect(run([["Thumb_Up", 0.6, 0], ["Thumb_Up", 0.6, 1000]]).fired).toEqual([]);
    expect(run([["Victory", 0.95, 0], ["Victory", 0.95, 1000]]).fired).toEqual([]);
  });

  it("restarts the hold when the pose breaks", () => {
    const { fired } = run([["Thumb_Up", 0.9, 0], [null, 0, 400], ["Thumb_Up", 0.9, 500], ["Thumb_Up", 0.9, 1000]]);
    expect(fired).toEqual([]);
  });

  it("waits out the cooldown before firing again", () => {
    const t1 = HOLD_MS;
    const { fired } = run([
      ["Thumb_Up", 0.9, 0], ["Thumb_Up", 0.9, t1],
      [null, 0, t1 + 100],
      ["Thumb_Up", 0.9, t1 + 200], ["Thumb_Up", 0.9, t1 + 200 + HOLD_MS],
      ["Thumb_Up", 0.9, t1 + GESTURE_COOLDOWN_MS + 100],
    ]);
    expect(fired).toEqual([t1, t1 + GESTURE_COOLDOWN_MS + 100]);
  });
});
