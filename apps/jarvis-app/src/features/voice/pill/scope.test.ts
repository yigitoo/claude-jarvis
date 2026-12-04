// Look tests ported from Hex `src/rune_hud/dot_scope/scope.rs` and `dot_scope.rs`
// (https://github.com/anomalyco/hex, MIT, Copyright (c) 2026 Christopher Langton).
import { describe, expect, it } from "vitest";
import { AUTO_MIN_SPAN, AutoLevel, fixedLevel } from "./autoLevel";
import { palette, TONES } from "./palette";
import { demoLoudness, Scope, type Frame, type Look, type Tuning } from "./scope";

/** The prototype's response: the fixed -40..-10 dB window and Sweep processing. */
const FIXED: Partial<Tuning> = { autoLevel: false };

function run(scope: Scope, seconds: number, frame: Frame) {
  for (let i = 0; i < Math.round(seconds * 60); i++) scope.advance(1 / 60, frame);
}

const recording = (level: number): Frame => ({ stage: "recording", visible: true, loudness: -40 + 30 * level, reduceMotion: false });
const processing = (look: Look = "sweep"): Frame => ({ ...recording(0), stage: "processing", look });
const done = (look: Look = "sweep"): Frame => ({ ...processing(look), stage: "done" });

const power = (s: Scope, n: number) => s.dots[2 * n] ?? 0;
const lit = (s: Scope) => Array.from({ length: s.columns * s.rows }, (_, n) => power(s, n)).reduce((a, b) => a + b, 0);

/** Mean distance of lit dots from the middle row, in rows. */
function spread(s: Scope): number {
  const mid = (s.rows - 1) / 2;
  let sum = 0;
  let weight = 0;
  for (let n = 0; n < s.columns * s.rows; n++) {
    sum += power(s, n) * Math.abs(Math.floor(n / s.columns) - mid);
    weight += power(s, n);
  }
  return sum / Math.max(weight, 1e-6);
}

describe("dot scope looks", () => {
  it("silence draws a resting braid and the voice widens it", () => {
    const quiet = new Scope(FIXED);
    run(quiet, 1.5, recording(0));
    expect(lit(quiet)).toBeGreaterThan(20);
    const loud = new Scope(FIXED);
    run(loud, 1.5, recording(0.8));
    expect(spread(loud)).toBeGreaterThan(spread(quiet) * 1.3);
    const pose = loud.pose();
    expect(Math.abs(pose.width - 112)).toBeLessThan(1);
    expect(pose.opacity).toBeGreaterThan(0.99);
    expect(pose.glow).toBeGreaterThan(0.2);
  });

  it("the resting braid breathes while silent", () => {
    const scope = new Scope(FIXED);
    run(scope, 1.5, recording(0));
    const a = spread(scope);
    run(scope, 2.75, recording(0));
    expect(Math.abs(spread(scope) - a)).toBeGreaterThan(0.02);
  });

  it("processing irons the braid flat, cools it and narrows the plate", () => {
    const scope = new Scope(FIXED);
    run(scope, 1, recording(0.8));
    const voice = spread(scope);
    run(scope, 1, processing("sweep"));
    expect(spread(scope)).toBeLessThan(voice * 0.6);
    const pose = scope.pose();
    expect(pose.cool).toBeGreaterThan(0.99);
    expect(Math.abs(pose.width - 76)).toBeLessThan(1);
  });

  it("flow keeps a turning braid where sweep irons it", () => {
    const flow = new Scope(FIXED);
    const sweep = new Scope(FIXED);
    for (const [s, look] of [[flow, "flow"], [sweep, "sweep"]] as const) {
      run(s, 1, recording(0.6));
      run(s, 1.2, processing(look));
    }
    expect(spread(flow)).toBeGreaterThan(spread(sweep) * 1.4);
  });

  it("done clears from the middle out for every look", () => {
    for (const look of ["sweep", "flow"] as const) {
      const scope = new Scope(FIXED);
      run(scope, 0.5, recording(0.5));
      run(scope, 1, processing(look));
      run(scope, 0.12, done(look));
      const column = (i: number) => Array.from({ length: scope.rows }, (_, j) => power(scope, j * scope.columns + i)).reduce((a, b) => a + b, 0);
      const middle = column(Math.floor(scope.columns / 2));
      const brightest = Math.max(...Array.from({ length: scope.columns }, (_, i) => column(i)));
      expect(middle, look).toBeLessThan(0.5 * brightest);
    }
  });

  it("done settles dark and hiding settles", () => {
    for (const look of ["sweep", "flow"] as const) {
      const scope = new Scope(FIXED);
      run(scope, 1, recording(0.5));
      run(scope, 0.6, processing(look));
      run(scope, 0.5, done(look));
      expect(lit(scope)).toBeLessThan(1);
      expect(scope.settled()).toBe(false);
      run(scope, 0.6, { ...done(look), visible: false });
      expect(scope.settled()).toBe(true);
    }
  });

  it("failure is coral", () => {
    const scope = new Scope(FIXED);
    run(scope, 0.5, recording(0.5));
    run(scope, 0.6, { ...recording(0), stage: "failed" });
    const colours = palette(scope.pose());
    expect(scope.pose().fail).toBeGreaterThan(0.99);
    colours.base.forEach((c, i) => expect(c).toBeCloseTo(TONES.coral.base[i] ?? 0, 2));
    expect(lit(scope)).toBeGreaterThan(5);
  });

  it("you are warm, the agent is cool", () => {
    const you = new Scope();
    run(you, 0.6, recording(0.5));
    expect(palette(you.pose()).base).toEqual(TONES.you.base);
    const agent = new Scope();
    run(agent, 0.6, { ...recording(0.5), agent: true });
    expect(agent.pose().cool).toBeGreaterThan(0.99);
  });

  it("enters narrow, small and soft, and springs to its width", () => {
    const scope = new Scope();
    scope.advance(1 / 60, recording(0));
    const first = scope.pose();
    expect(first.width).toBeLessThan(40);
    expect(first.scale).toBeLessThan(0.92);
    expect(first.softness).toBeGreaterThan(2);
    run(scope, 0.6, recording(0));
    expect(scope.pose().scale).toBeCloseTo(1, 2);
    expect(scope.pose().softness).toBeLessThan(0.05);
  });

  it("the frame rate does not change the picture", () => {
    const at60 = new Scope(FIXED);
    const at120 = new Scope(FIXED);
    for (let i = 0; i < 90; i++) {
      at60.advance(1 / 60, recording(0.6));
      at120.advance(1 / 120, recording(0.6));
      at120.advance(1 / 120, recording(0.6));
    }
    expect(Array.from(at60.dots)).toEqual(Array.from(at120.dots));
    expect(at60.pose()).toEqual(at120.pose());
  });

  it("reduced motion holds a still braid at full size", () => {
    const scope = new Scope(FIXED, true);
    const still = { ...recording(0), reduceMotion: true };
    run(scope, 3, still);
    const before = Array.from(scope.dots);
    run(scope, 0.5, still);
    const drift = Math.max(...before.map((v, i) => Math.abs(v - (scope.dots[i] ?? 0))));
    expect(drift).toBeLessThan(1e-3);
    expect(scope.pose().scale).toBe(1);
    expect(lit(scope)).toBeGreaterThan(20);
  });

  it("auto level lights a quiet voice the fixed window misses", () => {
    const auto = new Scope();
    const fixed = new Scope(FIXED);
    let a = 0;
    let f = 0;
    for (let i = 0; i < 240; i++) {
      const frame = { ...recording(0), loudness: demoLoudness(i / 60) };
      auto.advance(1 / 60, frame);
      fixed.advance(1 / 60, frame);
      if (i >= 120) {
        a += spread(auto);
        f += spread(fixed);
      }
    }
    expect(a).toBeGreaterThan(f * 1.25);
  });
});

describe("auto level", () => {
  /** Syllables peaking at `peak` dB over a room at `room` dB, 4 a second, at 240 Hz. */
  function speak(auto: AutoLevel, peak: number, room: number, seconds: number): number[] {
    const h = 1 / 240;
    return Array.from({ length: Math.floor(seconds / h) }, (_, i) => {
      const syllable = Math.max(Math.sin(Math.PI * 2 * 4 * i * h), 0);
      return auto.step(room + (peak - room) * Math.sqrt(syllable), h, 3, -60);
    });
  }
  const high = (levels: number[]) => [...levels].sort((x, y) => x - y)[Math.floor((levels.length * 9) / 10)] ?? 0;

  it("moves a quiet microphone as far as a loud one", () => {
    const quiet = new AutoLevel();
    speak(quiet, -36, -58, 4);
    const loud = new AutoLevel();
    speak(loud, -14, -50, 4);
    expect(high(speak(quiet, -36, -58, 2))).toBeGreaterThan(0.8);
    expect(high(speak(loud, -14, -50, 2))).toBeGreaterThan(0.8);
    expect(fixedLevel(-36)).toBeLessThan(0.2);
  });

  it("never boosts the room, and keeps a 16 dB span over a -60 dBFS floor", () => {
    const auto = new AutoLevel();
    speak(auto, -30, -55, 2);
    let last = 1;
    for (let i = 0; i < 20 * 240; i++) last = auto.step(-48, 1 / 240, 3, -60);
    expect(last).toBeLessThan(0.05);
    expect(auto.peak).toBeGreaterThanOrEqual(auto.room + AUTO_MIN_SPAN - 0.01);
    const silent = new AutoLevel();
    for (let i = 0; i < 20 * 240; i++) last = silent.step(-90, 1 / 240, 3, -60);
    expect(last).toBe(0);
    expect(silent.peak).toBeGreaterThanOrEqual(-60 + AUTO_MIN_SPAN - 0.01);
  });
});
