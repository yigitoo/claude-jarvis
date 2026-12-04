/**
 * The pill's dot colours for one frame: warm ember while you speak, cooling to agent blue while
 * Jarvis works or replies, coral on failure. Fresh sound burns toward the core colour.
 * The pill is near-black hardware in both themes, so there is only a dark palette.
 *
 * Adapted from Hex `palette` in `src/rune_hud/dot_scope/scope.rs` (https://github.com/anomalyco/hex),
 * Copyright (c) 2026 Christopher Langton, MIT. See NOTICE.md. The warm pair is our ember.
 */
import type { Pose } from "./scope";

export type Rgb = readonly [number, number, number];

export interface Palette {
  base: Rgb;
  core: Rgb;
}

/** sRGB 0..1. Ember follows --ember-400 (#fd9503); agent and coral are Hex's dark-mode pairs. */
export const TONES = {
  you: { base: [1.0, 0.6, 0.18], core: [1.0, 0.92, 0.8] },
  agent: { base: [0.7, 0.78, 0.9], core: [0.92, 0.95, 1.0] },
  coral: { base: [1.0, 0.38, 0.31], core: [1.0, 0.66, 0.6] },
} as const satisfies Record<string, Palette>;

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function palette(pose: Pick<Pose, "cool" | "fail">): Palette {
  const { you, agent, coral } = TONES;
  return {
    base: mixRgb(mixRgb(you.base, agent.base, pose.cool), coral.base, pose.fail),
    core: mixRgb(mixRgb(you.core, agent.core, pose.cool), coral.core, pose.fail),
  };
}

export const cssRgb = (c: Rgb, alpha = 1): string => `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)} / ${alpha})`;
