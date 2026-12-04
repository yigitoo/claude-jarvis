/**
 * Frame-rate independent spring physics for the voice pill.
 *
 * Ported from Hex `src/rune_hud/spring.rs` (https://github.com/anomalyco/hex),
 * Copyright (c) 2026 Christopher Langton, MIT. See NOTICE.md.
 */

const CRITICAL_DAMPING_TOLERANCE = 1e-4;
const TAU = Math.PI * 2;

/** Duration + bounce, SwiftUI mapping (omega = 2 pi / duration, zeta = 1 - bounce). */
export interface SpringSpec {
  readonly duration: number;
  readonly bounce: number;
}

export const spec = (duration: number, bounce: number): SpringSpec => ({ duration, bounce });

export const omegaOf = (s: SpringSpec): number => TAU / Math.max(s.duration, 0.01);

export function zetaOf(s: SpringSpec): number {
  return s.bounce >= 0 ? Math.max(1 - s.bounce, 0) : 1 / Math.max(1 + s.bounce, 0.01);
}

/** Width, walls and scale, coming in, changing and going: a little bounce. */
export const MORPH = spec(0.3, 0.15);
/** Short opacity-only crossfade kept when reduced motion is on. */
export const REDUCED_FADE = spec(0.16, 0);

/** Exact analytical damped harmonic oscillator. */
export class Spring {
  x: number;
  v = 0;
  target: number;

  constructor(x: number) {
    this.x = x;
    this.target = x;
  }

  /** Snaps to `x` and clears velocity (first paint, reduced motion). */
  jump(x: number): void {
    this.x = x;
    this.v = 0;
    this.target = x;
  }

  /** Retargets to `target` and advances by `dt` seconds with the closed-form propagator. */
  stepTo(target: number, s: SpringSpec, dt: number): void {
    this.target = target;
    this.step(s, dt);
  }

  /** Solved analytically in every damping regime, so it is stable and frame-rate independent. */
  step(s: SpringSpec, dt: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const omega = omegaOf(s);
    const zeta = zetaOf(s);
    const x0 = this.x - this.target;
    const v0 = this.v;

    if (zeta < 1 - CRITICAL_DAMPING_TOLERANCE) {
      const decay = zeta * omega;
      const omegaD = omega * Math.sqrt(1 - zeta * zeta);
      const exp = Math.exp(-decay * dt);
      const sin = Math.sin(omegaD * dt);
      const cos = Math.cos(omegaD * dt);
      const sinOverD = sin / omegaD;
      this.x = this.target + exp * (x0 * (cos + decay * sinOverD) + v0 * sinOverD);
      this.v = exp * (-x0 * omega * omega * sinOverD + v0 * (cos - decay * sinOverD));
    } else if (zeta > 1 + CRITICAL_DAMPING_TOLERANCE) {
      const root = Math.sqrt(zeta * zeta - 1);
      const slow = -omega / (zeta + root);
      const fast = -omega * (zeta + root);
      const denom = slow - fast;
      const slowExp = Math.exp(slow * dt);
      const fastExp = Math.exp(fast * dt);
      const p00 = (-fast * slowExp + slow * fastExp) / denom;
      const p01 = (slowExp - fastExp) / denom;
      const p10 = (slow * fast * (fastExp - slowExp)) / denom;
      const p11 = (slow * slowExp - fast * fastExp) / denom;
      this.x = this.target + p00 * x0 + p01 * v0;
      this.v = p10 * x0 + p11 * v0;
    } else {
      const exp = Math.exp(-omega * dt);
      const c = v0 + omega * x0;
      this.x = this.target + (x0 + c * dt) * exp;
      this.v = (v0 - omega * c * dt) * exp;
    }
  }

  /** Displacement and omega-scaled velocity are both within `eps` of the target. */
  settled(s: SpringSpec, eps: number): boolean {
    return Math.abs(this.x - this.target) <= eps && Math.abs(this.v) <= eps * omegaOf(s);
  }
}
