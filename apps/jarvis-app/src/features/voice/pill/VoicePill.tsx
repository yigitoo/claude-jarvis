import { useEffect, useMemo, useRef } from "react";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import type { VoicePhase } from "../voiceMode";
import { readOutputDb } from "../tts/outputMeter";
import { SILENT_DB } from "./autoLevel";
import { createPillRenderer } from "./pillRenderer";
import { PILL_LAYOUTS, type PillSize } from "./pillSizes";
import { demoLoudness, Scope, type Frame } from "./scope";
import { useMicMeter, type MicMeter } from "./useMicMeter";

/** What the pill shows: every voice phase but off. */
export type PillMode = Exclude<VoicePhase, "off">;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** Done shows this long before the plate leaves: a third into the 0.3 s wipe (Hex indicator.rs). */
const DONE_VISIBLE_S = 0.1;
/** With reduced motion the loop runs only long enough for the 0.16 s crossfade to finish. */
const REDUCED_RUN_S = 0.4;

const LABEL: Record<PillMode, string> = {
  listening: "Jarvis is listening. Stop",
  transcribing: "Jarvis is writing down what you said",
  thinking: "Jarvis is working on it. Hide",
  replying: "Jarvis is speaking. Stop",
  done: "Done",
  failed: "Voice stopped",
};

/** Each phase as the scope sees it: who talks (warm you, cool agent) and how work looks. */
const STAGES: Record<PillMode, Pick<Frame, "stage" | "look" | "agent">> = {
  listening: { stage: "recording" },
  replying: { stage: "recording", agent: true },
  transcribing: { stage: "processing", look: "sweep" },
  thinking: { stage: "processing", look: "flow" },
  done: { stage: "done" },
  failed: { stage: "failed" },
};

function loudnessFor(mode: PillMode, seconds: number, mic: MicMeter): number {
  if (mode === "listening") return mic.read();
  // Kokoro's WAVs play through Web Audio and are measured; speechSynthesis can't be, so the
  // agent speaks with Hex's synthetic voice.
  if (mode === "replying") return readOutputDb() ?? demoLoudness(seconds);
  return SILENT_DB;
}

/**
 * The voice pill: a near-black plate whose dot field is a braided oscilloscope (scope.ts). The
 * plate's width, scale, blur and opacity follow the scope's springs; it enters narrow, small
 * and soft, narrows while transcribing or thinking, and on done the field wipes from the
 * middle as it fades. Frames go straight to the DOM and canvas (no React render per frame);
 * the loop stops while the page is hidden, and reduced motion holds a still braid.
 */
export function VoicePill({ mode, size = "large", onStop }: { mode: PillMode; size?: PillSize; onStop: () => void }) {
  const plate = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const visible = usePageVisible();
  const reduced = useMediaQuery(REDUCED_MOTION);
  const mic = useMicMeter(visible && !reduced && mode === "listening");
  const layout = PILL_LAYOUTS[size];
  // One simulation per size, kept across phases so the plate morphs instead of restarting.
  const sim = useMemo(() => new Scope(layout.tuning), [layout]);
  const clock = useRef(0);

  useEffect(() => {
    const el = plate.current;
    const renderer = canvas.current ? createPillRenderer(canvas.current, layout) : null;
    if (!el) return;
    const stage = STAGES[mode];
    let since = 0;
    const frame = (dt: number) => {
      since += dt;
      clock.current += dt;
      const shown = mode !== "done" || since < DONE_VISIBLE_S;
      sim.advance(dt, { ...stage, visible: shown, reduceMotion: reduced, loudness: loudnessFor(mode, clock.current, mic) });
      const pose = sim.pose();
      el.style.width = `${pose.width * layout.scale}px`;
      el.style.opacity = String(pose.opacity);
      el.style.transform = `scale(${pose.scale})`;
      el.style.filter = pose.softness > 0.02 ? `blur(${pose.softness * layout.scale}px)` : "";
      renderer?.draw(sim, pose);
    };
    if (!visible) return frame(0);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame((now - last) / 1000);
      last = now;
      if (!reduced || since < REDUCED_RUN_S) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, visible, reduced, mic, layout, sim]);

  const { tuning, scale } = layout;
  return (
    <button
      ref={plate}
      type="button"
      onClick={onStop}
      aria-label={LABEL[mode]}
      title={LABEL[mode]}
      data-mode={mode}
      data-size={size}
      className="jv-pill relative flex shrink-0 items-center justify-center overflow-hidden rounded-full"
      style={{ width: 30 * scale, height: tuning.height * scale, opacity: 0 }}
    >
      <canvas
        ref={canvas}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ width: tuning.width * scale, height: tuning.height * scale }}
      />
    </button>
  );
}
