import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";

/**
 * The HUD's countdown timer. Kept as an end time (running) or the time left (paused), so it
 * survives closing the HUD and reloading the page; it is this device's own, never sent anywhere.
 */
export type HudTimer = { state: "idle" } | { state: "running"; endsAt: number; totalMs: number } | { state: "paused"; leftMs: number; totalMs: number };

const KEY = "jarvis.hud.timer";
export const TIMER_MAX_MS = 24 * 60 * 60 * 1000;

export const IDLE: HudTimer = { state: "idle" };

export function leftMs(t: HudTimer, now: number): number {
  if (t.state === "running") return Math.max(0, t.endsAt - now);
  if (t.state === "paused") return t.leftMs;
  return 0;
}

/** Add time: starts an idle timer, extends a running or paused one (capped at a day). */
export function addTime(t: HudTimer, ms: number, now: number): HudTimer {
  const left = Math.min(TIMER_MAX_MS, leftMs(t, now) + ms);
  if (t.state === "paused") return { state: "paused", leftMs: left, totalMs: Math.max(t.totalMs, left) };
  const totalMs = t.state === "running" ? Math.max(t.totalMs, left) : left;
  return { state: "running", endsAt: now + left, totalMs };
}

export function togglePause(t: HudTimer, now: number): HudTimer {
  if (t.state === "running") return { state: "paused", leftMs: leftMs(t, now), totalMs: t.totalMs };
  if (t.state === "paused") return { state: "running", endsAt: now + t.leftMs, totalMs: t.totalMs };
  return t;
}

/** Share of the timer still to go, 0-1 (the dial's arc). */
export function remainingShare(t: HudTimer, now: number): number {
  if (t.state === "idle" || t.totalMs <= 0) return 0;
  return Math.min(1, leftMs(t, now) / t.totalMs);
}

function valid(t: unknown): HudTimer {
  const v = t as Partial<{ state: string; endsAt: number; leftMs: number; totalMs: number }> | null;
  if (v?.state === "running" && typeof v.endsAt === "number" && typeof v.totalMs === "number") return { state: "running", endsAt: v.endsAt, totalMs: v.totalMs };
  if (v?.state === "paused" && typeof v.leftMs === "number" && typeof v.totalMs === "number") return { state: "paused", leftMs: v.leftMs, totalMs: v.totalMs };
  return IDLE;
}

export const hudTimer = createStore<HudTimer>(valid(readJson(KEY, null)));
hudTimer.subscribe(() => writeJson(KEY, hudTimer.get()));
