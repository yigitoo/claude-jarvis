/**
 * Pure maths for the voice pill's dot-matrix display: column levels in, dot brightness out.
 * No DOM, no time source; every function takes what it needs, so it is unit tested directly.
 *
 * Levels are per column, 0..1, symmetric around the middle. A column lights rows outward
 * from the centre row in proportion to its level; brightness falls off away from the centre
 * and columns near the ends are tapered, which gives the waveform its bright core.
 */

/** Pill outline (CSS px). apps/jarvis-desktop sizes the native pill window to fit it. */
export const PILL = { width: 220, height: 52 } as const;
/** Dot matrix: 48 x 7 round dots, 2.5 px across with 1.5 px gaps. */
export const GRID = { cols: 48, rows: 7, dot: 2.5, gap: 1.5 } as const;

export const DOT_COUNT = GRID.cols * GRID.rows;
const CENTER_ROW = (GRID.rows - 1) / 2;
const HALF = GRID.cols / 2;

/** What the pill shows. Listening covers speaking: the mic levels decide which it looks like. */
export type PillMode = "listening" | "thinking" | "replying";

/** Brightness of the centre row in silence: a flat, dim line. */
export const IDLE_LINE = 0.28;
/** Brightness lost per row away from the centre. */
const ROW_FALLOFF = 0.24;
/** Brightness of the end columns relative to the middle ones. */
const EDGE_FLOOR = 0.3;
/** Spectrum values below this (0..1 of the analyser's dB range) count as silence. */
export const NOISE_FLOOR = 0.32;
/** Above the gate, levels are curved so only strong bands reach the outer rows. */
const LEVEL_CURVE = 1.35;
/** Band widths grow with this power, so low pitches get about one analyser bin each. */
const BAND_CURVE = 1.6;
/** Voice band mapped onto the half-width (centre = low, ends = high). */
const VOICE_BAND_HZ = [90, 5000] as const;
/** Smoothing time constants: fast rise, slower fall. */
const ATTACK_MS = 45;
const RELEASE_MS = 170;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Per-column gain: 1 in the middle, EDGE_FLOOR at the ends (half-sine taper). */
export const COLUMN_TAPER: Float32Array = Float32Array.from({ length: GRID.cols }, (_, c) => {
  const s = Math.sin((Math.PI * (c + 0.5)) / GRID.cols);
  return EDGE_FLOOR + (1 - EDGE_FLOOR) * Math.pow(s, 0.7);
});

export const newLevels = (): Float32Array => new Float32Array(GRID.cols);
export const newFrame = (): Float32Array => new Float32Array(DOT_COUNT);

/** Write a half-width profile (index 0 = centre, HALF-1 = edge) into both halves of `out`. */
function mirror(out: Float32Array, valueAt: (h: number) => number): Float32Array {
  for (let h = 0; h < HALF; h++) {
    const v = clamp01(valueAt(h));
    out[HALF - 1 - h] = v;
    out[HALF + h] = v;
  }
  return out;
}

/**
 * Dot brightness (row-major, rows x cols, 0..1) for the given column levels. The centre row
 * never drops below `baseline`, so silence reads as a dim line rather than nothing.
 */
export function dotBrightness(levels: Float32Array, baseline: number, out: Float32Array = newFrame()): Float32Array {
  for (let c = 0; c < GRID.cols; c++) {
    const reach = clamp01(levels[c] ?? 0) * (COLUMN_TAPER[c] ?? 1) * (CENTER_ROW + 1);
    for (let r = 0; r < GRID.rows; r++) {
      const d = Math.abs(r - CENTER_ROW);
      const lit = clamp01(reach - d) * (1 - d * ROW_FALLOFF);
      out[r * GRID.cols + c] = d === 0 ? Math.max(lit, baseline) : lit;
    }
  }
  return out;
}

/** Inclusive-exclusive analyser bin range that covers the voice band. */
export function voiceBins(sampleRate: number, binCount: number): [number, number] {
  const hzPerBin = sampleRate / 2 / binCount;
  const lo = Math.max(1, Math.floor(VOICE_BAND_HZ[0] / hzPerBin));
  const hi = Math.min(binCount, Math.max(lo + HALF, Math.ceil(VOICE_BAND_HZ[1] / hzPerBin)));
  return [lo, hi];
}

/**
 * Analyser byte spectrum -> column levels. The voice band is split into HALF bands that widen
 * toward high pitches (low in the middle, high at the ends), gated so room noise stays at 0,
 * softened across neighbours so it reads as one waveform, and mirrored.
 */
export function spectrumToLevels(bins: Uint8Array, [lo, hi]: [number, number], out: Float32Array = newLevels()): Float32Array {
  const edge = (h: number) => Math.floor(lo + (hi - lo) * Math.pow(h / HALF, BAND_CURVE));
  const half = Float32Array.from({ length: HALF }, (_, h) => {
    const start = edge(h);
    const end = Math.max(start + 1, edge(h + 1));
    let sum = 0;
    for (let i = start; i < end; i++) sum += bins[i] ?? 0;
    const v = sum / (end - start) / 255;
    return Math.pow(clamp01((v - NOISE_FLOOR) / (1 - NOISE_FLOOR)), LEVEL_CURVE);
  });
  return mirror(out, (h) => {
    const here = half[h] ?? 0;
    return 0.25 * (half[h - 1] ?? here) + 0.5 * here + 0.25 * (half[h + 1] ?? here);
  });
}

/** Ease `current` toward `target` in place: ATTACK_MS when rising, RELEASE_MS when falling. */
export function smoothLevels(current: Float32Array, target: Float32Array, dtMs: number): Float32Array {
  const rise = 1 - Math.exp(-dtMs / ATTACK_MS);
  const fall = 1 - Math.exp(-dtMs / RELEASE_MS);
  for (let i = 0; i < current.length; i++) {
    const from = current[i] ?? 0;
    const to = target[i] ?? 0;
    current[i] = from + (to - from) * (to > from ? rise : fall);
  }
  return current;
}

/** Thinking: a soft bump that travels left to right along the centre rows. */
const SWEEP = { periodMs: 1700, width: 3.2, height: 0.42 } as const;

export function sweepLevels(tMs: number, out: Float32Array = newLevels()): Float32Array {
  const margin = SWEEP.width * 3;
  const pos = ((tMs % SWEEP.periodMs) / SWEEP.periodMs) * (GRID.cols + 2 * margin) - margin;
  for (let c = 0; c < GRID.cols; c++) {
    const x = (c - pos) / SWEEP.width;
    out[c] = SWEEP.height * Math.exp(-0.5 * x * x);
  }
  return out;
}

/**
 * Replying: speech synthesis output can't be measured, so this is a smooth synthetic waveform
 * (two travelling waves under a slow syllable envelope), symmetric like the live one.
 */
export function replyLevels(tMs: number, out: Float32Array = newLevels()): Float32Array {
  const envelope = 0.55 + 0.45 * Math.pow(Math.sin(tMs * 0.0024), 2);
  return mirror(out, (h) => {
    const x = h / HALF;
    const wave = 0.5 + 0.28 * Math.sin(tMs * 0.0047 - x * 5.2) + 0.2 * Math.sin(tMs * 0.0073 + x * 8.9);
    return wave * envelope * (1 - 0.45 * x);
  });
}

/** One still frame per mode, for prefers-reduced-motion. */
export function staticLevels(mode: PillMode, out: Float32Array = newLevels()): Float32Array {
  if (mode === "thinking") return mirror(out, () => 0.22);
  if (mode === "replying") return replyLevels(900, out);
  return out.fill(0);
}
