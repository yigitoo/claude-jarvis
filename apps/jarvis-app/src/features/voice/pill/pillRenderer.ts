import { DOT_COUNT, GRID } from "./dotGrid";

/** Lit dots are drawn in this many alpha steps: one path per step keeps a frame to ~16 fills. */
const ALPHA_STEPS = 16;
const PITCH = GRID.dot + GRID.gap;
/** Grid footprint in CSS px. */
export const GRID_SIZE = { width: GRID.cols * PITCH - GRID.gap, height: GRID.rows * PITCH - GRID.gap } as const;

export interface PillRenderer {
  /** Draw one frame of dot brightness (row-major, 0..1). */
  draw(frame: Float32Array): void;
}

/** Dot colours come from the design tokens (styles.css: --pill-dot-off, --pill-dot-on). */
function tokens(el: Element) {
  const css = getComputedStyle(el);
  return { off: css.getPropertyValue("--pill-dot-off").trim(), on: css.getPropertyValue("--pill-dot-on").trim() };
}

function addDot(path: Path2D, i: number) {
  const x = (i % GRID.cols) * PITCH + GRID.dot / 2;
  const y = Math.floor(i / GRID.cols) * PITCH + GRID.dot / 2;
  path.moveTo(x + GRID.dot / 2, y);
  path.arc(x, y, GRID.dot / 2, 0, Math.PI * 2);
}

/**
 * Canvas renderer for the dot matrix, sharp at any devicePixelRatio. The unlit grid is drawn
 * once into a cached Path2D; each frame adds lit dots grouped by alpha. Returns null where
 * canvas 2D is unavailable (tests, very old engines).
 */
export function createPillRenderer(canvas: HTMLCanvasElement): PillRenderer | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(GRID_SIZE.width * dpr);
  canvas.height = Math.round(GRID_SIZE.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = tokens(canvas);
  const unlit = new Path2D();
  for (let i = 0; i < DOT_COUNT; i++) addDot(unlit, i);

  return {
    draw(frame) {
      ctx.clearRect(0, 0, GRID_SIZE.width, GRID_SIZE.height);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.off;
      ctx.fill(unlit);
      const steps = Array.from({ length: ALPHA_STEPS }, () => new Path2D());
      const used = new Set<number>();
      for (let i = 0; i < DOT_COUNT; i++) {
        const step = Math.round((frame[i] ?? 0) * ALPHA_STEPS);
        if (step <= 0) continue;
        const k = Math.min(step, ALPHA_STEPS) - 1;
        const path = steps[k];
        if (!path) continue;
        addDot(path, i);
        used.add(k);
      }
      ctx.fillStyle = colors.on;
      for (const k of used) {
        const path = steps[k];
        if (!path) continue;
        ctx.globalAlpha = (k + 1) / ALPHA_STEPS;
        ctx.fill(path);
      }
    },
  };
}
