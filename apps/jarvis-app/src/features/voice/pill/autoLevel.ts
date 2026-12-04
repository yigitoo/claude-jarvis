/**
 * Loudness helpers and the slow auto level that makes a quiet and a loud microphone move the
 * pill alike.
 *
 * Ported from Hex `src/rune_hud/dot_scope.rs` (`loudness`, `fixed_level`, `AutoLevel`),
 * https://github.com/anomalyco/hex, Copyright (c) 2026 Christopher Langton, MIT. See NOTICE.md.
 */

/** Loudness reported when there is no signal at all, dBFS. */
export const SILENT_DB = -120;

/** A meter's RMS as dBFS. */
export const loudness = (rms: number): number => 20 * Math.log10(Math.max(rms, 0) + 1e-6);

/** The prototype's fixed window: -40 dB silent through -10 dB full. */
export const fixedLevel = (db: number): number => Math.min(1, Math.max(0, (db + 40) / 30));

/** The quietest the speaker's peak may be thought to be, above the room. */
export const AUTO_MIN_SPAN = 16;
/** How far below the peak the level starts. */
const AUTO_RANGE = 24;
/** How far above the room the level starts. */
const AUTO_ROOM_MARGIN = 5;
const AUTO_ATTACK = 0.04;
const ROOM_FALL = 0.3;
const ROOM_RISE = 6;

const follow = (value: number, target: number, h: number, time: number): number =>
  value + (target - value) * (1 - Math.exp(-h / Math.max(time, 1e-3)));

/**
 * The loudest the speaker has recently been reads as full and the room as silent. The peak
 * rises within 40 ms and falls back over `release`; the room falls to any quieter moment in
 * 0.3 s and creeps up over 6 s, so speech never becomes the room. The peak never sits less
 * than 16 dB above the room or `noiseFloor`, so silence is never boosted to full.
 */
export class AutoLevel {
  /** A laptop microphone at talking distance: peaks near -30 dB over a room near -55 dB. */
  peak = -30;
  room = -55;

  /** Steps `h` seconds at `db` dBFS and returns the 0..1 level. */
  step(db: number, h: number, release: number, noiseFloor: number): number {
    const x = Math.max(db, SILENT_DB);
    this.room = follow(this.room, x, h, x < this.room ? ROOM_FALL : ROOM_RISE);
    const lowest = Math.max(this.room, noiseFloor) + AUTO_MIN_SPAN;
    this.peak = x > this.peak ? follow(this.peak, x, h, AUTO_ATTACK) : follow(this.peak, lowest, h, release);
    this.peak = Math.max(this.peak, lowest);
    return this.level(x, noiseFloor);
  }

  /** Where `db` sits in the current window, 0..1, without learning from it. */
  level(db: number, noiseFloor: number): number {
    const low = Math.max(Math.max(this.room, noiseFloor) + AUTO_ROOM_MARGIN, this.peak - AUTO_RANGE);
    return Math.min(1, Math.max(0, (db - low) / Math.max(this.peak - low, 1)));
  }
}
