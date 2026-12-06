import { useEffect, useRef } from "react";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { cx } from "../../../shared/lib/cx";
import { readOutputDb } from "../../voice/tts/outputMeter";
import { demoLoudness } from "../../voice/pill/scope";
import { useMicMeter, type MicMeter } from "../../voice/pill/useMicMeter";
import type { HudMode } from "../hudState";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** dBFS that maps to a still core, and to a full one. */
const FLOOR_DB = -62;
const CEIL_DB = -12;
/** Seconds for the level to rise (fast, like a voice) and to fall (slow, like a glow). */
const ATTACK_S = 0.05;
const RELEASE_S = 0.35;

/** Brand colours, read once from the tokens (canvas can't use var()). */
function palette(el: Element) {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return { ember: v("--ember-400", "#fd9503"), deep: v("--ember-900", "#5a0104"), hot: v("--ember-50", "#fde9d6"), danger: v("--ember-600", "#fe0102") };
}

const dbToLevel = (db: number) => Math.min(1, Math.max(0, (db - FLOOR_DB) / (CEIL_DB - FLOOR_DB)));

/** 0-1 loudness the core follows: the mic while listening, Jarvis's voice while speaking. */
function target(mode: HudMode, t: number, mic: MicMeter): number {
  switch (mode) {
    case "listening":
      return dbToLevel(mic.read());
    case "speaking":
      return dbToLevel(readOutputDb() ?? demoLoudness(t));
    case "thinking":
      return 0.28 + 0.08 * Math.sin(t * 3.1);
    case "failed":
      return 0.1;
    default:
      // Idle: a slow breath, a little brighter when the wake word is armed.
      return (mode === "armed" ? 0.14 : 0.08) + 0.05 * Math.sin(t * 1.3);
  }
}

/** Still level per mode, for reduced motion. */
const STILL: Record<HudMode, number> = { standby: 0.08, armed: 0.16, listening: 0.45, thinking: 0.3, speaking: 0.45, failed: 0.1 };

function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** A Fibonacci sphere: evenly spread unit points, made once per size class. */
function spherePoints(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    out[i * 3] = Math.cos(th) * r;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(th) * r;
  }
  return out;
}

/** Turns per second, per mode: thinking spins up, standby barely drifts. */
const SPIN: Record<HudMode, number> = { standby: 0.04, armed: 0.06, listening: 0.08, thinking: 0.32, speaking: 0.1, failed: 0.02 };

interface Frame {
  pts: Float32Array;
  /** Scratch for projected points: x, y, depth. */
  proj: Float32Array;
  order: Uint16Array;
  angle: number;
}

function draw(ctx: CanvasRenderingContext2D, size: number, level: number, t: number, mode: HudMode, c: ReturnType<typeof palette>, f: Frame) {
  const mid = size / 2;
  ctx.clearRect(0, 0, size, size);
  const tone = mode === "failed" ? c.danger : c.ember;
  const quiet = mode === "standby" ? 0.6 : 1;

  // Bloom behind the sphere.
  const bloom = ctx.createRadialGradient(mid, mid, 0, mid, mid, size * (0.42 + 0.08 * level));
  bloom.addColorStop(0, hexA(tone, 0.16 * quiet + 0.14 * level));
  bloom.addColorStop(1, hexA(tone, 0));
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, size, size);

  // Rotate, tilt, and swell with the voice: each point moves out along its normal by a moving wave.
  const R = size * (0.3 + 0.025 * level);
  const tilt = 0.38;
  const ca = Math.cos(f.angle), sa = Math.sin(f.angle), ct = Math.cos(tilt), st = Math.sin(tilt);
  const n = f.pts.length / 3;
  const amp = 0.04 + 0.16 * level;
  for (let i = 0; i < n; i++) {
    let x = f.pts[i * 3]!, y = f.pts[i * 3 + 1]!, z = f.pts[i * 3 + 2]!;
    const d = 1 + amp * Math.sin(x * 5 + t * 1.7) * Math.cos(y * 4 - t * 1.3) * Math.sin(z * 3 + t * 0.9);
    x *= d; y *= d; z *= d;
    const x1 = x * ca - z * sa, z1 = x * sa + z * ca;
    const y1 = y * ct - z1 * st, z2 = y * st + z1 * ct;
    f.proj[i * 3] = mid + x1 * R;
    f.proj[i * 3 + 1] = mid + y1 * R;
    f.proj[i * 3 + 2] = z2;
  }
  // Back to front, so the near side covers the far one.
  f.order.sort((a, b) => f.proj[a * 3 + 2]! - f.proj[b * 3 + 2]!);
  const dot = Math.max(0.6, size / 520);
  for (let k = 0; k < n; k++) {
    const i = f.order[k]!;
    const depth = (f.proj[i * 3 + 2]! + 1) / 2;
    ctx.fillStyle = depth > 0.86 ? hexA(c.hot, (0.5 + 0.5 * depth) * quiet) : hexA(tone, (0.1 + 0.85 * depth) * quiet);
    ctx.beginPath();
    ctx.arc(f.proj[i * 3]!, f.proj[i * 3 + 1]!, dot * (0.55 + 1.6 * depth), 0, Math.PI * 2);
    ctx.fill();
  }

  // The orbit: a tilted hairline with an ember arc and a bead that travels faster while thinking.
  ctx.save();
  ctx.translate(mid, mid);
  ctx.rotate(-0.18);
  const ox = size * 0.47, oy = size * 0.11;
  ctx.lineWidth = Math.max(1, size / 900);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.beginPath();
  ctx.ellipse(0, 0, ox, oy, 0, 0, Math.PI * 2);
  ctx.stroke();
  const bead = t * (mode === "thinking" ? 2.4 : 0.5);
  ctx.strokeStyle = hexA(tone, 0.75 * quiet);
  ctx.lineWidth = Math.max(1.2, size / 600);
  ctx.beginPath();
  ctx.ellipse(0, 0, ox, oy, 0, bead - 1.1, bead);
  ctx.stroke();
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.arc(Math.cos(bead) * ox, Math.sin(bead) * oy, Math.max(2, size / 220), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function makeFrame(size: number): Frame {
  // Fewer points on a small canvas (the phone, the core beside the stage).
  const n = size < 400 ? 700 : size < 800 ? 1400 : 2000;
  const order = new Uint16Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  return { pts: spherePoints(n), proj: new Float32Array(n * 3), order, angle: 0.6 };
}

/**
 * The HUD's centre: a sphere of ember points that turns, swells with the voice (the mic while
 * listening, Jarvis's own voice while speaking) and spins up while thinking, with an orbit. Frames go straight to the canvas; the loop
 * stops while the page is hidden, and reduced motion draws one still frame per mode.
 */
export function HudCore({ mode, className }: { mode: HudMode; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const visible = usePageVisible();
  const reduced = useMediaQuery(REDUCED_MOTION);
  const mic = useMicMeter(visible && !reduced && mode === "listening");
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const colours = palette(el);
    let size = 0;
    let f: Frame | null = null;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const css = el.clientWidth;
      size = Math.round(css * dpr);
      if (el.width !== size) el.width = el.height = size;
      if (!f || f.pts.length !== makeFrame(size).pts.length) f = makeFrame(size);
    };
    fit();
    const ro = new ResizeObserver(() => {
      fit();
      if (reduced) draw(ctx, size, STILL[modeRef.current], 0, modeRef.current, colours, f!);
    });
    ro.observe(el);

    if (reduced || !visible) {
      draw(ctx, size, STILL[mode], 0, mode, colours, f!);
      return () => ro.disconnect();
    }

    let raf = 0;
    let level = STILL[mode];
    let last = performance.now();
    const start = last;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - start) / 1000;
      const goal = target(modeRef.current, t, mic);
      const k = 1 - Math.exp(-dt / (goal > level ? ATTACK_S : RELEASE_S));
      level += (goal - level) * k;
      f!.angle += dt * Math.PI * 2 * SPIN[modeRef.current];
      draw(ctx, size, level, t, modeRef.current, colours, f!);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // `mode` is read through modeRef while animating; it restarts the effect only when still.
  }, [reduced, visible, mic, reduced ? mode : null]);

  return <canvas ref={canvas} aria-hidden="true" className={cx("block aspect-square", className)} />;
}
