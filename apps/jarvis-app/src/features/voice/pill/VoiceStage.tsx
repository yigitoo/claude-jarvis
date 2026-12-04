import type { PillMode } from "./dotGrid";
import { VoicePill } from "./VoicePill";

const CAPTION: Record<PillMode, string> = { listening: "Listening · tap to finish", thinking: "Working", replying: "Speaking" };

/**
 * Voice mode on stage: the live transcript set big and calm above the dot-matrix pill, with a
 * fine instrument caption. Used by the composer (in place of its field) and the overlay.
 */
export function VoiceStage({ mode, transcript, onStop }: { mode: PillMode; transcript?: string; onStop: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 pt-2 pb-1">
      {transcript !== undefined ? (
        <p aria-live="polite" className="jv-rise line-clamp-4 max-w-[28ch] text-center text-xl font-medium text-balance">
          {transcript || <span className="text-subtle">Go ahead, I'm listening.</span>}
        </p>
      ) : null}
      <div className="relative isolate">
        <span aria-hidden="true" className="pointer-events-none absolute -inset-x-20 -inset-y-12 -z-10 [background:var(--voice-glow)]" />
        <VoicePill mode={mode} onStop={onStop} />
      </div>
      <p className="micro-label" aria-hidden="true">
        {CAPTION[mode]}
      </p>
    </div>
  );
}
