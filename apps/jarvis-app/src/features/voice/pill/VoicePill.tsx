import { useEffect, useRef } from "react";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { dotBrightness, IDLE_LINE, newFrame, newLevels, PILL, replyLevels, smoothLevels, staticLevels, sweepLevels, type PillMode } from "./dotGrid";
import { createPillRenderer, GRID_SIZE } from "./pillRenderer";
import { useMicLevels, type MicLevels } from "./useMicLevels";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** Longest frame step fed to smoothing, so a stalled tab doesn't jump. */
const MAX_DT_MS = 100;

const LABEL: Record<PillMode, string> = {
  listening: "Jarvis is listening. Stop",
  thinking: "Jarvis is working on it. Hide",
  replying: "Jarvis is speaking. Stop",
};

function targetLevels(mode: PillMode, tMs: number, mic: MicLevels, out: Float32Array): Float32Array {
  if (mode === "thinking") return sweepLevels(tMs, out);
  if (mode === "replying") return replyLevels(tMs, out);
  return mic.read(out) ? out : out.fill(0);
}

/**
 * The voice pill: a near-black capsule with a 48x7 dot-matrix that shows the mic as a
 * symmetric waveform, a sweep while a task runs and a synthetic waveform while Jarvis speaks.
 * Frames are drawn straight to canvas (no React render per frame); the loop stops while the
 * page is hidden, and reduced motion gets one still frame per mode. Clicking it calls onStop.
 */
export function VoicePill({ mode, onStop }: { mode: PillMode; onStop: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef(newLevels());
  const visible = usePageVisible();
  const reduced = useMediaQuery(REDUCED_MOTION);
  const mic = useMicLevels(visible && !reduced && mode === "listening");

  useEffect(() => {
    const renderer = canvas.current ? createPillRenderer(canvas.current) : null;
    if (!renderer) return;
    const frame = newFrame();
    const target = newLevels();
    if (reduced || !visible) {
      renderer.draw(dotBrightness(staticLevels(mode, target), IDLE_LINE, frame));
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      smoothLevels(levels.current, targetLevels(mode, now, mic, target), Math.min(now - last, MAX_DT_MS));
      renderer.draw(dotBrightness(levels.current, IDLE_LINE, frame));
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, visible, reduced, mic]);

  return (
    <button
      type="button"
      onClick={onStop}
      aria-label={LABEL[mode]}
      title={LABEL[mode]}
      data-mode={mode}
      className="jv-pill-in pressable flex shrink-0 items-center justify-center rounded-full border border-pill-line bg-pill shadow-pill"
      style={{ width: PILL.width, height: PILL.height }}
    >
      <canvas ref={canvas} aria-hidden="true" style={{ width: GRID_SIZE.width, height: GRID_SIZE.height }} />
    </button>
  );
}
