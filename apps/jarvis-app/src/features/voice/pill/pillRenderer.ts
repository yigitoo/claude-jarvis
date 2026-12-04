/**
 * Canvas renderer for the dot scope: the glow behind the voice and two-tone dots (base colour,
 * burning toward the core colour while the sound is fresh), sharp at any devicePixelRatio.
 * The plate itself (fill, rim, glint, shadow) is CSS on the pill element.
 *
 * The dot shapes and alpha curve are ported from the dot pass of Hex `src/rune_hud.wgsl`
 * (https://github.com/anomalyco/hex), Copyright (c) 2026 Christopher Langton, MIT. See NOTICE.md.
 */
import { cssRgb, mixRgb, palette, type Rgb } from "./palette";
import type { PillLayout } from "./pillSizes";
import type { Pose, Scope } from "./scope";
import { smoothstep } from "./scope";

/** Core mix is drawn in this many steps (one colour string each per frame). */
const CORE_STEPS = 10;
/** Unlit dot alpha and full alpha on the dark plate. */
const UNLIT = 0.07;
const FULL = 0.96;
const CURVE = 0.9;
const HALO = 0.132;
const GLOW_STRENGTH = 0.3 * 0.55;

export interface PillRenderer {
  draw(scope: Scope, pose: Pose): void;
}

/** Signed distance from `p` to a rounded box centred at the origin (negative inside). */
function roundedBox(px: number, py: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Returns null where canvas 2D is unavailable (tests, very old engines). */
export function createPillRenderer(canvas: HTMLCanvasElement, layout: PillLayout): PillRenderer | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { scale, tuning } = layout;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const unit = dpr * scale;
  canvas.width = Math.round(tuning.width * unit);
  canvas.height = Math.round(tuning.height * unit);
  // Origin at the plate's middle, lengths in Hex points.
  const toPoints = () => ctx.setTransform(unit, 0, 0, unit, canvas.width / 2, canvas.height / 2);
  const steps: string[] = new Array<string>(CORE_STEPS + 1).fill("");

  const disc = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  const glow = (pose: Pose, base: Rgb, core: Rgb) => {
    if (pose.glow <= 0.01) return;
    const reach = 34 + 20 * pose.glow;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
    const middle = mixRgb(base, core, 0.5);
    const strength = GLOW_STRENGTH * Math.min(1, pose.glow);
    g.addColorStop(0, cssRgb(middle, strength));
    g.addColorStop(1, cssRgb(base, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(-tuning.width / 2, -tuning.height / 2, tuning.width, tuning.height);
  };

  return {
    draw(scope, pose) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      toPoints();
      const { base, core } = palette(pose);
      for (let k = 0; k <= CORE_STEPS; k++) steps[k] = cssRgb(mixRgb(base, core, (k / CORE_STEPS) * 0.9));
      glow(pose, base, core);

      const { columns, rows, dots } = scope;
      const pitch = tuning.spacing;
      const halfW = pose.width / 2;
      const halfH = tuning.height / 2;
      const radius = halfH;
      const presence = 0.5 + 0.5 * Math.max(pose.live, pose.cool);
      for (let j = 0; j < rows; j++) {
        const y = (j - (rows - 1) / 2) * pitch;
        const floor = UNLIT * (1 - 0.7 * smoothstep(0.35, 0.95, Math.abs(y) / halfH)) * presence * pose.grid;
        for (let i = 0; i < columns; i++) {
          const x = (i - (columns - 1) / 2) * pitch;
          const mask = smoothstep(1.4, 4.6, -roundedBox(x, y, halfW, halfH, radius));
          if (mask <= 0) continue;
          const n = j * columns + i;
          const power = Math.max(dots[2 * n] ?? 0, 1e-5);
          const fresh = dots[2 * n + 1] ?? 0;
          const alpha = floor + (FULL - floor) * Math.pow(power, CURVE * (1.4 + (1 - 1.4) * fresh));
          const shrink = 1 + (0.82 + 0.18 * fresh - 1) * smoothstep(0.03, 0.2, power);
          const r = (0.25 + 0.17 * Math.pow(power, 0.6)) * shrink * pitch;
          const coreAmount = Math.min(Math.max(power * power * 1.1, 0), 0.9) * (0.3 + 0.7 * fresh);
          ctx.fillStyle = steps[Math.round((coreAmount / 0.9) * CORE_STEPS)] ?? steps[0] ?? "";
          if (power > 0.05) {
            ctx.globalAlpha = HALO * power * power * mask;
            disc(x, y, r * 2);
          }
          ctx.globalAlpha = Math.min(alpha * mask, 1);
          disc(x, y, r);
        }
      }
    },
  };
}
