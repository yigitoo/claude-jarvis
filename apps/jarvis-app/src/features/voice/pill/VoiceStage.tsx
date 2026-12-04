import { cx } from "../../../shared/lib/cx";
import { VoicePill, type PillMode } from "./VoicePill";

const CAPTION: Record<PillMode, string> = {
  listening: "Listening · tap to finish",
  transcribing: "Writing it down",
  thinking: "Working",
  replying: "Speaking",
  done: "Done",
  failed: "Voice stopped",
};

/**
 * Voice mode on stage: the live transcript set big and calm above the large dot-scope pill,
 * with a fine instrument caption (the reason, on failure). Used by the composer (in place of
 * its field) and the overlay.
 */
export function VoiceStage({ mode, transcript, message, onStop }: { mode: PillMode; transcript?: string; message?: string; onStop: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 pt-2 pb-1">
      {transcript !== undefined ? (
        <p aria-live="polite" className="jv-rise line-clamp-4 max-w-[28ch] text-center text-xl font-medium text-balance">
          {transcript || <span className="text-subtle">Go ahead, I'm listening.</span>}
        </p>
      ) : null}
      <div className="relative isolate flex h-[52px] w-[220px] items-center justify-center">
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute -inset-x-20 -inset-y-12 -z-10 transition-opacity duration-300 [background:var(--voice-glow)]",
            mode === "listening" ? "opacity-100" : "opacity-0",
          )}
        />
        <VoicePill mode={mode} size="large" onStop={onStop} />
      </div>
      <p className={cx("micro-label", mode === "failed" && "text-danger-text")} role={mode === "failed" ? "status" : undefined} aria-hidden={mode === "failed" ? undefined : true}>
        {mode === "failed" && message ? message : CAPTION[mode]}
      </p>
    </div>
  );
}
