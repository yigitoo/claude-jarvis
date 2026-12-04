// Ported from the tests in Hex `src/rune_hud/spring.rs` (MIT, Copyright (c) 2026 Christopher Langton).
import { describe, expect, it } from "vitest";
import { MORPH, omegaOf, spec, Spring, zetaOf } from "./spring";

const SNAP = spec(0.25, 0);
const SETTLE = spec(0.3, 0);

describe("spring", () => {
  it("maps duration and bounce like SwiftUI", () => {
    expect(omegaOf(SNAP)).toBeCloseTo((Math.PI * 2) / 0.25, 4);
    expect(zetaOf(SNAP)).toBe(1);
    expect(zetaOf(MORPH)).toBeCloseTo(0.85, 5);
    expect(zetaOf(spec(0.3, -0.2))).toBeGreaterThan(1);
  });

  it("two short steps equal one long step in every damping regime", () => {
    for (const s of [SNAP, MORPH, spec(0.25, 0.15), spec(0.35, -0.25)]) {
      const split = Object.assign(new Spring(-2.5), { v: 4, target: 6 });
      const direct = Object.assign(new Spring(-2.5), { v: 4, target: 6 });
      split.step(s, 0.013);
      split.step(s, 0.021);
      direct.step(s, 0.034);
      expect(Math.abs(split.x - direct.x)).toBeLessThan(2e-4);
      expect(Math.abs(split.v - direct.v)).toBeLessThan(2e-4);
    }
  });

  it("draws the same path at 60, 120 and 240 Hz", () => {
    const simulate = (hz: number) => {
      const s = new Spring(0);
      for (let i = 0; i < hz / 2; i++) s.stepTo(1, MORPH, 1 / hz);
      return s.x;
    };
    expect(simulate(60)).toBeCloseTo(simulate(120), 4);
    expect(simulate(120)).toBeCloseTo(simulate(240), 4);
  });

  it("keeps its momentum when retargeted mid-flight", () => {
    const s = new Spring(0);
    s.stepTo(1, SETTLE, 0.08);
    const before = s.x;
    expect(before).toBeGreaterThan(0.1);
    s.stepTo(0, SETTLE, 0.001);
    expect(s.x).toBeGreaterThan(before);
    expect(s.settled(SETTLE, 1e-3)).toBe(false);
  });
});
