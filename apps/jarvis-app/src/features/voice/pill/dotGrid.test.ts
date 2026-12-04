import { describe, expect, it } from "vitest";
import {
  COLUMN_TAPER,
  dotBrightness,
  GRID,
  IDLE_LINE,
  newLevels,
  NOISE_FLOOR,
  replyLevels,
  smoothLevels,
  spectrumToLevels,
  staticLevels,
  sweepLevels,
  voiceBins,
} from "./dotGrid";

const CENTER = 3;
const at = (frame: Float32Array, row: number, col: number) => frame[row * GRID.cols + col] ?? Number.NaN;
const row = (frame: Float32Array, r: number) => Array.from(frame.subarray(r * GRID.cols, (r + 1) * GRID.cols));
const isMirrored = (levels: Float32Array) => Array.from(levels).every((v, i) => Math.abs(v - (levels[GRID.cols - 1 - i] ?? -1)) < 1e-6);

describe("dotBrightness", () => {
  it("silence is a flat dim centre line and nothing else", () => {
    const frame = dotBrightness(newLevels(), IDLE_LINE);
    expect(row(frame, CENTER).every((v) => Math.abs(v - IDLE_LINE) < 1e-6)).toBe(true);
    for (let r = 0; r < GRID.rows; r++) if (r !== CENTER) expect(row(frame, r).every((v) => v === 0)).toBe(true);
  });

  it("a loud column lights outward from the centre, brightest in the middle", () => {
    const levels = newLevels().fill(1);
    const frame = dotBrightness(levels, 0);
    const mid = GRID.cols / 2;
    const column = Array.from({ length: GRID.rows }, (_, r) => at(frame, r, mid));
    expect(column.every((v) => v > 0)).toBe(true);
    expect(column[CENTER]).toBe(Math.max(...column));
    expect(at(frame, 0, mid)).toBeCloseTo(at(frame, GRID.rows - 1, mid));
    expect(at(frame, 1, mid)).toBeGreaterThan(at(frame, 0, mid));
  });

  it("attenuates the edge columns", () => {
    const frame = dotBrightness(newLevels().fill(1), 0);
    expect(at(frame, CENTER - 2, 0)).toBeLessThan(at(frame, CENTER - 2, GRID.cols / 2));
    expect(COLUMN_TAPER[0]).toBeLessThan(COLUMN_TAPER[GRID.cols / 2] ?? 0);
  });

  it("clamps out-of-range levels", () => {
    const frame = dotBrightness(newLevels().fill(7), 0);
    expect(Math.max(...frame)).toBeLessThanOrEqual(1);
  });
});

describe("spectrumToLevels", () => {
  const range = voiceBins(48000, 256);

  it("keeps room noise at zero", () => {
    const quiet = new Uint8Array(256).fill(Math.floor(NOISE_FLOOR * 255) - 2);
    expect(Array.from(spectrumToLevels(quiet, range)).every((v) => v === 0)).toBe(true);
  });

  it("is symmetric, with low pitches in the middle", () => {
    const bins = new Uint8Array(256);
    for (let i = 0; i < bins.length; i++) bins[i] = Math.max(0, 230 - i * 4);
    const levels = spectrumToLevels(bins, range);
    expect(isMirrored(levels)).toBe(true);
    expect(levels[GRID.cols / 2]).toBeGreaterThan(levels[GRID.cols - 1] ?? 1);
  });

  it("covers the voice band with at least one bin per band", () => {
    const [lo, hi] = range;
    expect(lo).toBeGreaterThanOrEqual(1);
    expect(hi - lo).toBeGreaterThanOrEqual(GRID.cols / 2);
  });
});

describe("smoothLevels", () => {
  it("rises faster than it falls", () => {
    const up = smoothLevels(newLevels(), newLevels().fill(1), 16)[0] ?? 0;
    const down = 1 - (smoothLevels(newLevels().fill(1), newLevels(), 16)[0] ?? 1);
    expect(up).toBeGreaterThan(down);
    expect(up).toBeLessThan(1);
  });

  it("settles on the target", () => {
    const current = newLevels();
    const target = newLevels().fill(0.6);
    for (let i = 0; i < 120; i++) smoothLevels(current, target, 16);
    expect(current[5]).toBeCloseTo(0.6, 3);
  });
});

describe("synthetic levels", () => {
  it("the thinking sweep moves left to right", () => {
    const peak = (levels: Float32Array) => Array.from(levels).indexOf(Math.max(...levels));
    expect(peak(sweepLevels(700))).toBeGreaterThan(peak(sweepLevels(500)));
    expect(Math.max(...sweepLevels(600))).toBeLessThan(0.5);
  });

  it("the reply waveform is symmetric and moves over time", () => {
    const a = replyLevels(1000);
    const b = replyLevels(1200);
    expect(isMirrored(a)).toBe(true);
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });

  it("reduced motion: listening is silent, other modes are fixed frames", () => {
    expect(Math.max(...staticLevels("listening"))).toBe(0);
    expect(Array.from(staticLevels("replying"))).toEqual(Array.from(staticLevels("replying")));
    expect(Math.max(...staticLevels("thinking"))).toBeGreaterThan(0);
  });
});
