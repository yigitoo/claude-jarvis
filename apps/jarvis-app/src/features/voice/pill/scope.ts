/**
 * Dot scope: the voice pill's field of dots, lit by a braided pair of oscilloscope traces that
 * follow the voice. Steps at a fixed 240 Hz, so every frame rate draws the same picture, and
 * yields one (brightness, freshness) pair per dot for pillRenderer.ts to draw. Pure: time and
 * loudness are passed in, nothing is read from the DOM.
 *
 * Ported from Hex `src/rune_hud/dot_scope/scope.rs` and `src/rune_hud/dot_scope.rs` (`Tuning`),
 * https://github.com/anomalyco/hex, Copyright (c) 2026 Christopher Langton, MIT. See NOTICE.md.
 * Left out: HUD Lab knobs, the Pulse look, crisp start, and spanning a field held by one end.
 * Lengths are in Hex points; the pill draws them at its own scale (pillSizes.ts).
 */
import { AutoLevel, fixedLevel } from "./autoLevel";
import { MORPH, REDUCED_FADE, spec, Spring } from "./spring";

const TAU = Math.PI * 2;
const STEP = 1 / 240;
const HISTORY = 512;
const CHANNELS = 5;
const SAMPLES_PER_COLUMN = 3;
const SPEEDS = [0.8, 1.25, 1.85, 2.6] as const;
const BASE = [0.55, 0.42, 0.3, 0.2] as const;
const SPATIAL = [1.4, 2.4, 3.8, 5.6] as const;
const START_WIDTH = 30;
const ENTER = 0.42;
const WIPE = 0.3;
const PASS_INSET = 9;
const PHOSPHOR_HEAD = 0.15;
const BREATH_PERIOD = 5.5;
export const HIDDEN_SCALE = 0.9;
export const HIDDEN_SOFTNESS = 3;
/** How much the resting helix swells while Flow works. */
const WORK_HELIX = 2.6;
/** Flow's bands sit this far apart, as a share of the processing width. */
const FLOW_SPACING = 0.7;
/** The recording carrier's slowest turn, Hz. */
const CARRIER_REST = 0.14;
/** How long Sweep's beam takes to fade where it is once done begins, s. */
const BEAM_FADE = 0.14;

export type Stage = "recording" | "processing" | "done" | "failed";
/** How processing looks: Sweep irons the braid flat under a beam, Flow keeps it turning with light flowing through. */
export type Look = "sweep" | "flow";

export interface Tuning {
  columns: number;
  rows: number;
  /** Dot pitch, pt. */
  spacing: number;
  /** Plate width while recording, pt. */
  width: number;
  /** Plate width while processing, pt. */
  processingWidth: number;
  height: number;
  braidSpeed: number;
  /** Helix turns across the plate. */
  helixCycles: number;
  gain: number;
  /** The amplitude spring's frequency, Hz. */
  response: number;
  /** How long the level takes to fall, s. */
  release: number;
  /** How fast the voice's history travels out from the centre, pt/s. */
  historySpeed: number;
  /** The phosphor tail, s. */
  phosphor: number;
  glow: number;
  /** One processing beam pass, s. */
  shimmerPass: number;
  shimmer: number;
  autoLevel: boolean;
  autoRelease: number;
  /** Input below this never lights the scope, dBFS. */
  noiseFloor: number;
}

/** Hex's defaults: 43 x 9 dots at 2.6 pt on a 112 x 26 plate that narrows to 76 while processing. */
export const DEFAULT_TUNING: Tuning = {
  columns: 43,
  rows: 9,
  spacing: 2.6,
  width: 112,
  processingWidth: 76,
  height: 26,
  braidSpeed: 1,
  helixCycles: 1.6,
  gain: 1,
  response: 6.5,
  release: 0.15,
  historySpeed: 150,
  phosphor: 0.6,
  glow: 1,
  shimmerPass: 0.55,
  shimmer: 1,
  autoLevel: true,
  autoRelease: 3,
  noiseFloor: -60,
};

/** How many whole columns fit in `room` pt at `spacing`. */
export const columnsIn = (room: number, spacing: number): number => Math.max(1, Math.floor(room / spacing + 1e-3) + 1);

/** What the pill wants this frame. */
export interface Frame {
  stage: Stage;
  visible: boolean;
  /** Microphone loudness, dBFS. */
  loudness: number;
  reduceMotion: boolean;
  /** Processing look (default Flow). */
  look?: Look;
  /** The agent is the one talking: recording cools like processing does. */
  agent?: boolean;
}

/** The plate's pose and the field's global terms. */
export interface Pose {
  width: number;
  height: number;
  opacity: number;
  scale: number;
  softness: number;
  /** 0 warm (you) .. 1 cool (the agent). */
  cool: number;
  /** 0 .. 1 coral (failure). */
  fail: number;
  glow: number;
  grid: number;
  live: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const expFollow = (h: number, time: number) => 1 - Math.exp(-h / time);

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

const bump = (d: number, w: number) => Math.exp(-(d / w) * (d / w));

/** From `start` moving at `speed` to rest at `end` as t goes 0..1 over WIPE: a cubic Hermite. */
function hermite(start: number, speed: number, end: number, tIn: number): number {
  const t = clamp(tIn, 0, 1);
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * start + (t3 - 2 * t2 + t) * WIPE * speed + (3 * t2 - 2 * t3) * end;
}

const passPosition = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(p, 0, 1));
const remEuclid = (a: number, b: number) => ((a % b) + b) % b;

class Voice {
  level = 0;
  reservoir = 0;
  energy = 0;
  kick = 0;
  kickVelocity = 0;
  /** The prototype's spectrum bands, all equal to the level: only a meter is measured. */
  band = 0;

  step(raw: number, h: number): void {
    const previous = this.level;
    this.level += (raw - this.level) * expFollow(h, raw > this.level ? 0.035 : 0.095);
    const rise = Math.max((this.level - previous) / h, 0);
    this.reservoir += (1.75 * this.level * this.level - this.reservoir / 1.8) * h;
    this.energy = 1 - Math.exp(-this.reservoir * 1.45);
    const w = TAU * 1.3;
    const z = 0.22;
    this.kickVelocity += (-w * w * this.kick - 2 * z * w * this.kickVelocity + 15 * rise + 2.2 * this.level) * h;
    this.kick += this.kickVelocity * h;
    this.band += (raw - this.band) * expFollow(h, raw > this.band ? 0.025 : 0.14);
  }
}

class Trace {
  envelope = 0;
  amplitude = 0;
  amplitudeVelocity = 0;
  glowFast = 0;
  glowSpring = 0;
  glowSpringVelocity = 0;
  glowSlow = 0;
  glow = 0;
  readonly history = new Float32Array(HISTORY * CHANNELS);
  head = 0;

  constructor(readonly phases: number[]) {}

  tick(voice: Voice, live: number, speed: number, t: Tuning, h: number): void {
    const follow = (value: number, target: number, rise: number, fall: number) => value + (target - value) * expFollow(h, target > value ? rise : fall);
    this.envelope = follow(this.envelope, voice.level, 0.022, t.release);
    const w = TAU * t.response;
    this.amplitudeVelocity += (-w * w * (this.amplitude - this.envelope) - 2 * 0.52 * w * this.amplitudeVelocity) * h;
    this.amplitude += this.amplitudeVelocity * h;
    this.glowFast = follow(this.glowFast, voice.level, 0.045, 0.13);
    const gw = TAU * 3.6;
    this.glowSpringVelocity += (-gw * gw * (this.glowSpring - this.glowFast) - 2 * 0.5 * gw * this.glowSpringVelocity) * h;
    this.glowSpring += this.glowSpringVelocity * h;
    this.glowSlow = follow(this.glowSlow, voice.level, 0.15, 0.7);
    const swell = 0.8 * Math.max(this.glowSpring - 0.25, 0) + 0.04 * Math.max(voice.kick, -0.5);
    this.glow = Math.min(Math.max(swell, 0) + 0.42 * this.glowSlow + 0.2 * voice.energy, 1.15) * live;
    const go = 0.6 + 1.1 * Math.min(this.envelope * 1.6, 1);
    for (let c = 0; c < 4; c++) this.phases[c] = ((this.phases[c] ?? 0) + h * TAU * (SPEEDS[c] ?? 0) * go * speed) % TAU;
    const emphasis = 0.35 + 0.65 * Math.min(voice.band / (voice.band + 0.06), 2);
    const offset = this.head * CHANNELS;
    const amplitude = Math.max(this.amplitude, 0) * live;
    this.history[offset] = amplitude;
    for (let c = 0; c < 4; c++) this.history[offset + 1 + c] = amplitude * (BASE[c] ?? 0) * emphasis;
    this.head = (this.head + 1) % HISTORY;
  }

  /** The channel's value `delay` seconds ago, interpolated. */
  past(delay: number, channel: number): number {
    const d = Math.min(delay / STEP, HISTORY - 2);
    const i = Math.floor(d);
    const k = d - i;
    const a = (this.head + 2 * HISTORY - 1 - i) % HISTORY;
    const b = (a + HISTORY - 1) % HISTORY;
    return (this.history[a * CHANNELS + channel] ?? 0) * (1 - k) + (this.history[b * CHANNELS + channel] ?? 0) * k;
  }
}

/** Flow's bands: light at `x`, bands `spacing` apart with one at `offset`. */
function flowLight(x: number, offset: number, spacing: number): number {
  return bump(remEuclid(x - offset + spacing / 2, spacing) - spacing / 2, 7);
}

/** How the trace is drawn this instant: (amplitude, brightness, swell) at x. */
type ScanAt = (x: number) => [number, number, number];

interface Scan {
  helix: number;
  decay: number;
  tail: number;
  grid: number;
  at: ScanAt;
}

/** The Dot scope simulation. */
export class Scope {
  readonly tuning: Tuning;
  readonly columns: number;
  readonly rows: number;
  /** Each dot's (brightness, freshness), interleaved, row by row. */
  readonly dots: Float32Array;
  stage: Stage = "recording";
  look: Look = "flow";
  private elapsed = 0;
  private speedAtDone = 0;
  private doneFrom = 0;
  private lookAtDone: Look = "flow";
  private flowOffset = 0;
  private flowTurn = 0;
  private readonly auto = new AutoLevel();
  private level = 0;
  private readonly voices = [new Voice(), new Voice()] as const;
  private readonly traces = [new Trace([0.1, 1.7, 3.3, 4.6]), new Trace([2.4, 0.6, 5.1, 1.9])] as const;
  private live = 0;
  private carrier = 0;
  private time = 0;
  private steps = 0;
  private pending = 0;
  private reduceMotion = false;
  private agent = false;
  private readonly head: [Float32Array, Float32Array];
  private readonly tail: [Float32Array, Float32Array];
  private readonly ys: [Float32Array, Float32Array];
  private readonly brightness: [Float32Array, Float32Array];
  private grid = 0;
  private readonly width = new Spring(START_WIDTH);
  private readonly opacity = new Spring(0);
  private readonly scale = new Spring(HIDDEN_SCALE);
  private readonly softness = new Spring(HIDDEN_SOFTNESS);
  private readonly cool = new Spring(0);
  private readonly fail = new Spring(0);

  constructor(tuning: Partial<Tuning> = {}, reduceMotion = false) {
    this.tuning = { ...DEFAULT_TUNING, ...tuning };
    this.columns = Math.max(2, Math.round(this.tuning.columns));
    this.rows = Math.max(1, Math.round(this.tuning.rows));
    const dots = this.columns * this.rows;
    const samples = (this.columns - 1) * SAMPLES_PER_COLUMN + 1;
    this.dots = new Float32Array(dots * 2);
    this.head = [new Float32Array(dots), new Float32Array(dots)];
    this.tail = [new Float32Array(dots), new Float32Array(dots)];
    this.ys = [new Float32Array(samples), new Float32Array(samples)];
    this.brightness = [new Float32Array(samples), new Float32Array(samples)];
    if (reduceMotion) {
      this.scale.jump(1);
      this.softness.jump(0);
      this.width.jump(this.tuning.width);
    }
  }

  pose(): Pose {
    return {
      width: Math.max(this.width.x, this.tuning.height),
      height: this.tuning.height,
      opacity: clamp(this.opacity.x, 0, 1),
      scale: Math.max(this.scale.x, 0.01),
      softness: clamp(this.softness.x, 0, HIDDEN_SOFTNESS),
      cool: clamp(this.cool.x, 0, 1),
      fail: clamp(this.fail.x, 0, 1),
      glow: ((this.traces[0].glow + this.traces[1].glow) / 2) * this.tuning.glow,
      grid: this.grid,
      live: this.live,
    };
  }

  /** The 0..1 level the voice follows now, before the gain. */
  currentLevel(): number {
    return this.level;
  }

  /** Faded out after being hidden. */
  settled(): boolean {
    return this.opacity.target === 0 && this.opacity.x < 0.002;
  }

  /** Advances by `dt` seconds in fixed 240 Hz steps. */
  advance(dt: number, frame: Frame): void {
    const look = frame.look ?? "flow";
    const lookChanged = frame.stage === "processing" && look !== this.look;
    if (frame.stage !== this.stage || lookChanged) {
      if (frame.stage === "done") this.armDone();
      if (frame.stage === "processing") this.flowOffset = -this.width.x / 2 - 4;
      this.stage = frame.stage;
      this.elapsed = 0;
    }
    if (frame.stage === "processing") this.look = look;
    this.reduceMotion = frame.reduceMotion;
    this.agent = frame.agent ?? false;
    this.pending += clamp(dt, 0, 0.25);
    while (this.pending >= STEP) {
      this.pending -= STEP;
      this.step(frame);
    }
  }

  private step(frame: Frame): void {
    const h = STEP;
    const t = this.tuning;
    const recording = this.stage === "recording" && frame.visible;
    if (recording) this.level = t.autoLevel ? this.auto.step(frame.loudness, h, t.autoRelease, t.noiseFloor) : fixedLevel(frame.loudness);
    else this.level = 0;
    const level = recording ? clamp(this.level * t.gain, 0, 1) : 0;
    this.voices[0].step(level, h);
    this.voices[1].step(level * 0.85, h);
    this.live += ((recording ? 1 : 0) - this.live) * expFollow(h, 0.55);
    const speed = frame.reduceMotion ? 0 : t.braidSpeed;
    this.traces[0].tick(this.voices[0], this.live, speed, t, h);
    this.traces[1].tick(this.voices[1], this.live, speed, t, h);
    const energy = Math.max(this.voices[0].energy, this.voices[1].energy);
    const working = this.stage === "processing" || this.stage === "done";
    const flowing = working && this.look === "flow";
    this.flowTurn += ((flowing ? 1 : 0) - this.flowTurn) * expFollow(h, 0.25);
    if (working) this.flowOffset += this.flowSpeed() * h;
    const rest = CARRIER_REST + 0.22 * energy;
    const turn = rest + (this.flowTurnHz() - rest) * this.flowTurn;
    this.carrier = (this.carrier + h * TAU * turn * speed) % TAU;

    const width = this.stage === "recording" ? t.width : this.stage === "failed" ? this.width.target : t.processingWidth;
    const cool = working || (this.stage === "recording" && this.agent) ? 1 : 0;
    const fail = this.stage === "failed" ? 1 : 0;
    const shown = frame.visible ? 1 : 0;
    const fade = spec(MORPH.duration, 0);
    if (frame.reduceMotion) {
      this.width.jump(width);
      this.scale.jump(1);
      this.softness.jump(0);
      this.opacity.stepTo(shown, REDUCED_FADE, h);
      this.cool.stepTo(cool, REDUCED_FADE, h);
      this.fail.stepTo(fail, REDUCED_FADE, h);
    } else {
      this.width.stepTo(width, MORPH, h);
      this.opacity.stepTo(shown, fade, h);
      this.scale.stepTo(frame.visible ? 1 : HIDDEN_SCALE, MORPH, h);
      this.softness.stepTo(frame.visible ? 0 : HIDDEN_SOFTNESS, fade, h);
      this.cool.stepTo(cool, fade, h);
      this.fail.stepTo(fail, fade, h);
    }

    this.elapsed += h;
    this.time += h;
    this.steps += 1;
    if (this.steps % 2 === 0) this.beam(2 * h);
  }

  private workPeriod(): number {
    return 2 * Math.max(this.tuning.shimmerPass, 0.05);
  }

  private flowSpacing(): number {
    return FLOW_SPACING * this.tuning.processingWidth;
  }

  private flowSpeed(): number {
    return this.flowSpacing() / this.workPeriod();
  }

  /** The carrier turn that moves the helix at Flow's band speed, Hz. */
  private flowTurnHz(): number {
    return (this.flowSpeed() * this.tuning.helixCycles) / Math.max(this.width.x, 1);
  }

  private pulseSpeed(): number {
    return (this.tuning.processingWidth / 2 + 12) / (1.4 * this.workPeriod());
  }

  /** Done clears from the middle out, its front already moving. */
  private armDone(): void {
    this.speedAtDone = 1.5 * this.pulseSpeed();
    this.doneFrom = this.stage === "processing" ? this.elapsed : 0;
    this.lookAtDone = this.stage === "processing" ? this.look : "flow";
  }

  /** Sweep's beam strength `elapsed` into processing. */
  private processHead(elapsed: number): number {
    const pass = Math.max(this.tuning.shimmerPass, 0.05);
    return (2.2 + Math.abs(Math.sin(Math.PI * (elapsed / pass + 0.5)))) * smoothstep(0, 0.14, elapsed) * this.tuning.shimmer;
  }

  private processFront(elapsed: number, width: number): number {
    const pass = Math.max(this.tuning.shimmerPass, 0.05);
    const position = 0.5 - 0.5 * Math.cos(Math.PI * (elapsed / pass + 0.5));
    return -width / 2 + PASS_INSET + (width - 2 * PASS_INSET) * position;
  }

  private scan(width: number): Scan {
    const e = this.elapsed;
    const still = (): Scan => ({ helix: 1, decay: 1, tail: 1, grid: 1, at: () => [1, 1, 0] });
    if (this.stage === "failed" || this.reduceMotion) return still();
    if (this.stage === "recording") {
      const reach = (width / 2 + 12) * passPosition(e / ENTER);
      const head = 2.8 * (1 - smoothstep(0.08, ENTER, e));
      const unfold = smoothstep(0, 0.1, e);
      return {
        helix: 1,
        decay: 1,
        tail: 1,
        grid: Math.min(e / 0.3, 1),
        at: (x) => {
          const d = Math.abs(x);
          const drawn = unfold * (1 - smoothstep(Math.max(reach - 14, 0), Math.max(reach, 0.001), d));
          const amplitude = drawn * (1 - smoothstep(Math.max(reach - 22, 0), Math.max(reach - 3, 0.001), d));
          const beam = head * bump(d - reach, 6);
          const swell = 1.8 * unfold * (head / 2.8) * bump(d - Math.max(reach - 14, 0), 14);
          return [amplitude, amplitude + beam, swell];
        },
      };
    }
    const offset = this.flowOffset;
    const spacing = this.flowSpacing();
    if (this.stage === "processing" && this.look === "flow") {
      const enter = smoothstep(0, 0.35, e);
      const head = 2.5 * smoothstep(0.05, 0.3, e) * this.tuning.shimmer;
      const swell = 0.9 * enter;
      return {
        helix: 1 + (WORK_HELIX - 1) * enter,
        decay: 1,
        tail: 1,
        grid: 1,
        at: (x) => {
          const light = flowLight(x, offset, spacing);
          return [1, 1 + head * light, swell * light];
        },
      };
    }
    if (this.stage === "processing") {
      const iron = 1 - smoothstep(0, 0.28, e);
      const head = this.processHead(e);
      const front = this.processFront(e, width);
      return { helix: iron, decay: 1, tail: 1, grid: 1, at: (x) => [iron, iron + head * bump(x - front, 5), 0] };
    }
    // Done, for every look: a front clears the field from the middle out as it collapses.
    const sweep = this.lookAtDone === "sweep";
    const front = hermite(0, this.speedAtDone, width / 2 + 8, e / WIPE);
    const head = 2.8 * smoothstep(0, 0.04, e) * (1 - smoothstep(0.22, 0.32, e));
    const beam = sweep && this.doneFrom > 0 ? this.processHead(this.doneFrom + e) * (1 - smoothstep(0, BEAM_FADE, e)) : 0;
    const beamAt = this.processFront(this.doneFrom + e, width);
    const field = sweep ? 0 : 1;
    const glow = (sweep ? 0 : 2.5) * this.tuning.shimmer * (1 - smoothstep(0, 0.18, e));
    return {
      helix: sweep ? 0 : WORK_HELIX,
      decay: 1 - 0.6 * smoothstep(0, 0.12, e),
      tail: 1 - smoothstep(0, 0.15, e),
      grid: 1 - smoothstep(0.2, 0.4, e),
      at: (x) => {
        const d = Math.abs(x);
        const keep = field * smoothstep(front - 12, front - 2, d);
        const light = flowLight(x, offset, spacing);
        return [keep, keep * (1 + glow * light) + head * bump(d - front, 6) + beam * bump(x - beamAt, 5), keep * 0.9 * light];
      },
    };
  }

  /** Draws both traces into the dot field and decays the phosphor. */
  private beam(hb: number): void {
    const { columns, rows } = this;
    const sub = SAMPLES_PER_COLUMN;
    const samples = (columns - 1) * sub + 1;
    const pitch = this.tuning.spacing;
    const width = Math.max(this.width.x, this.tuning.height);
    const scan = this.scan(width);
    this.grid = scan.grid;
    const mid = (rows - 1) / 2;
    const half = mid - 0.55;
    const breath = this.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin((this.time * TAU) / BREATH_PERIOD);
    const rest = (0.55 + 0.35 * breath) * (0.4 + 0.6 * this.live) * scan.helix;
    const halfWidth = width / 2;
    for (let k = 0; k < 2; k++) {
      const trace = this.traces[k as 0 | 1];
      const sign = k === 0 ? 1 : -1;
      const ys = this.ys[k as 0 | 1];
      const brightness = this.brightness[k as 0 | 1];
      for (let s = 0; s < samples; s++) {
        const x = (s / sub - (columns - 1) / 2) * pitch;
        if (Math.abs(x) > halfWidth) {
          ys[s] = mid;
          brightness[s] = 0;
          continue;
        }
        const [amplitude, bright, swell] = scan.at(x);
        const own = Math.abs(x);
        const xn = (x + halfWidth) / width;
        const ends = Math.min(smoothstep(-halfWidth + 3, -halfWidth + 17, x), smoothstep(-halfWidth + 3, -halfWidth + 17, -x));
        const reach = 1 - 0.8 * smoothstep(14, halfWidth, own);
        const delay = own / this.tuning.historySpeed;
        const a = trace.past(delay, 0);
        let spread = 0;
        for (let c = 0; c < 4; c++) spread += trace.past(delay, 1 + c) * Math.sin(TAU * (SPATIAL[c] ?? 0) * xn - (trace.phases[c] ?? 0));
        const helix = (rest + swell + half * 0.55 * a * reach) * Math.sin(TAU * this.tuning.helixCycles * xn - this.carrier);
        const y = half * Math.tanh((helix + half * 0.7 * spread * reach) / half) * ends * amplitude;
        ys[s] = mid - sign * y;
        const spatial = (0.3 + 0.7 * Math.min(a * 1.8, 1)) * (0.45 + 0.55 * ends);
        brightness[s] = spatial * amplitude + 0.36 * Math.max(bright - amplitude, 0);
      }
      for (let s = 0; s < samples; s++) {
        const slope = (((ys[Math.min(s + 1, samples - 1)] ?? 0) - (ys[Math.max(s - 1, 0)] ?? 0)) * sub) / 2;
        brightness[s] = (brightness[s] ?? 0) * (0.45 + 0.55 / Math.sqrt(1 + 0.22 * slope * slope));
      }
    }

    const headKeep = Math.exp(-hb / (PHOSPHOR_HEAD * scan.decay));
    const tailKeep = Math.exp(-hb / (this.tuning.phosphor * scan.decay));
    const dx = 1 / sub;
    for (let i = 0; i < columns; i++) {
      const s0 = Math.max(i - 3, 0) * sub;
      const s1 = Math.min((i + 3) * sub, samples - 1);
      for (let j = 0; j < rows; j++) {
        const n = j * columns + i;
        let now = 0;
        let total = 0;
        let dark = 1;
        for (let k = 0; k < 2; k++) {
          const ys = this.ys[k as 0 | 1];
          let best = Number.MAX_VALUE;
          let nearest = i * sub;
          for (let s = s0; s < s1; s++) {
            const ay = ys[s] ?? 0;
            const dy = (ys[s + 1] ?? 0) - ay;
            const px = i - s * dx;
            const py = j - ay;
            const t = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1);
            const ex = px - t * dx;
            const ey = py - t * dy;
            const d2 = ex * ex + ey * ey;
            if (d2 < best) {
              best = d2;
              nearest = s;
            }
          }
          const b = this.brightness[k as 0 | 1][nearest] ?? 0;
          const onBeam = Math.exp(-best / 0.25);
          const instant = Math.min(onBeam + 0.5 * Math.exp(-Math.sqrt(best) / 0.8), 1.2) * b;
          const core = onBeam * b;
          const heads = this.head[k as 0 | 1];
          const tails = this.tail[k as 0 | 1];
          heads[n] = Math.max((heads[n] ?? 0) * headKeep, core);
          tails[n] = Math.max((tails[n] ?? 0) * tailKeep, core);
          const light = Math.max(instant, heads[n] ?? 0, 0.55 * scan.tail * (tails[n] ?? 0));
          dark *= 1 - Math.min(light, 1);
          now += instant;
          total += light;
        }
        this.dots[2 * n] = clamp(1 - dark, 0, 1);
        this.dots[2 * n + 1] = Math.min(now / Math.max(total, 1e-4), 1);
      }
    }
  }
}

/** Hex's synthetic voice (phrases of syllables near 4.5 a second), as a laptop mic hears it, dBFS. */
export function demoLoudness(time: number): number {
  const PHRASE = 2.4;
  const SPOKEN = 1.7;
  const phrase = Math.floor(time / PHRASE);
  const t = time - phrase * PHRASE;
  if (t > SPOKEN) return -58 + 28 * 0.04;
  const shape = Math.pow(Math.sin((Math.PI * t) / SPOKEN), 0.4);
  const rate = TAU * (4.3 + 0.6 * Math.sin(phrase * 1.7));
  const syllable = 0.5 + 0.5 * Math.sin(rate * t + phrase);
  const stress = 0.75 + 0.25 * Math.sin(TAU * 1.1 * t + 2 * phrase);
  return -58 + 28 * clamp(0.08 + 0.82 * shape * Math.pow(syllable, 1.6) * stress, 0, 1);
}
