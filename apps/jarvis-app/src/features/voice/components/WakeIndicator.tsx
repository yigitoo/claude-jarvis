import { AudioLines } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { wakeState } from "../wakeStore";

const text = { listening: "Listening for “Jarvis”", heard: "Heard you", paused: "Wake word paused", denied: "Microphone blocked" } as const;

/** Small pill in the top bar while hands-free mode is on. */
export function WakeIndicator() {
  const state = wakeState.use();
  if (state === "off" || state === "unsupported") return null;
  return (
    <span
      role="status"
      title={text[state]}
      className={cx(
        "mr-1 inline-flex h-7 items-center gap-1.5 rounded-full border px-2 text-xs",
        state === "heard" ? "border-signal text-signal-text" : "border-line text-muted",
      )}
    >
      <AudioLines className={cx("size-3.5", state === "listening" && "motion-safe:animate-pulse")} aria-hidden="true" />
      <span className="sr-only wide:not-sr-only">{text[state]}</span>
    </span>
  );
}
