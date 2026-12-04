import { Mic, MicOff } from "lucide-react";
import type { usePushToTalk } from "../hooks/usePushToTalk";
import { cx } from "../../../shared/lib/cx";

type PushToTalk = ReturnType<typeof usePushToTalk>;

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
        "pressable relative inline-flex size-11 shrink-0 items-center justify-center rounded-md pointer-fine:size-8",
        listening ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
        dictation.state === "unsupported" && "opacity-50",
      )}
    >
      {listening ? <span aria-hidden="true" className="absolute inset-0 rounded-md ring-2 ring-accent/40 motion-safe:animate-pulse" /> : null}
      {dictation.state === "denied" ? (
        <MicOff className="size-5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Mic className="size-5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
