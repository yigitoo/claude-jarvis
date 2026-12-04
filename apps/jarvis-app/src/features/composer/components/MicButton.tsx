import { Mic, MicOff } from "lucide-react";
import type { usePushToTalk } from "../hooks/usePushToTalk";
import { cx } from "../../../shared/lib/cx";

type PushToTalk = ReturnType<typeof usePushToTalk>;

/** Dictation into the field: tap to toggle, hold to talk. Lit with the signal while listening. */
export function MicButton({ ptt, disabled }: { ptt: PushToTalk; disabled?: boolean }) {
  const { listening, dictation, handlers } = ptt;
  return (
    <button
      type="button"
      {...handlers}
      onContextMenu={(e) => e.preventDefault()}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? "Stop dictation" : "Dictate"}
      title={listening ? "Stop dictation" : "Dictate: tap, or hold to talk"}
      className={cx(
        "pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40 pointer-fine:size-9",
        listening ? "bg-signal-soft text-signal" : "text-muted hover:bg-surface-2 hover:text-fg",
        dictation.state === "unsupported" && "opacity-50",
      )}
    >
      {dictation.state === "denied" ? (
        <MicOff className="size-5 pointer-fine:size-4.5" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Mic className="size-5 pointer-fine:size-4.5" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
