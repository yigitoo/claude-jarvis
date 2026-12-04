import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { unsupportedNote } from "../../voice/speechErrors";
import { useDictation } from "../../voice/useDictation";

/** Held longer than this = push-to-talk (release stops). Shorter = tap to toggle. */
const HOLD_THRESHOLD_MS = 400;

/** Mic button behavior on top of useDictation: tap toggles, press-and-hold talks. */
export function usePushToTalk(lang: string, onPhrase: (t: string) => void) {
  const dictation = useDictation(lang, onPhrase);
  const [note, setNote] = useState<string | null>(null);
  const pressedAt = useRef(0);
  const listening = dictation.state === "listening";
  /** Listening, or waiting for the computer to transcribe what was said. */
  const busy = listening || dictation.state === "transcribing";

  const toggle = () => {
    if (dictation.state === "unsupported") return setNote(unsupportedNote());
    if (dictation.state === "transcribing") return;
    setNote(null);
    pressedAt.current = performance.now();
    if (listening) dictation.stop();
    else dictation.start();
  };

  /** Start listening (no toggle): the composer's "talk to Jarvis" button. */
  const begin = () => {
    if (dictation.state === "unsupported") return setNote(unsupportedNote());
    setNote(null);
    if (!busy) dictation.start();
  };

  const release = () => {
    if (listening && performance.now() - pressedAt.current > HOLD_THRESHOLD_MS) dictation.stop();
  };

  const handlers = {
    // Touch starts on pointer-down for instant response; mouse and keyboard use click.
    onPointerDown: (e: PointerEvent) => {
      if (e.button === 0 && e.pointerType !== "mouse") toggle();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClick: (e: MouseEvent) => {
      const type = (e.nativeEvent as globalThis.PointerEvent).pointerType;
      if (type !== "touch" && type !== "pen") toggle();
    },
  };

  return { dictation, listening, busy, message: note ?? dictation.error, handlers, begin, stop: dictation.stop };
}
