import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { unsupportedNote } from "../../voice/speechErrors";
import { useDictation } from "../../voice/useDictation";

/** Held longer than this = push-to-talk (release stops). Shorter = tap to toggle. */
const HOLD_THRESHOLD_MS = 400;
/** A click this soon after a pointer-up ends that pointer press. */
const POINTER_CLICK_MS = 500;

/** Mic button behavior on top of useDictation: tap toggles, press-and-hold talks. */
export function usePushToTalk(lang: string, onPhrase: (t: string) => void) {
  const dictation = useDictation(lang, onPhrase);
  const [note, setNote] = useState<string | null>(null);
  const pressedAt = useRef(0);
  const pointerUpAt = useRef(-Infinity);
  /** A pointer is down on the button: letting go is what sends. */
  const [holding, setHolding] = useState(false);
  // Read by the recorder on every check: while the button is held, a pause doesn't end the turn.
  const heldRef = useRef(false);
  heldRef.current = holding;
  const startOptions = { autoEnd: () => !heldRef.current };
  const listening = dictation.state === "listening";
  /** Listening, or waiting for the computer to transcribe what was said. */
  const busy = listening || dictation.state === "transcribing";

  const toggle = () => {
    if (dictation.state === "unsupported") return setNote(unsupportedNote());
    if (dictation.state === "transcribing") return;
    setNote(null);
    pressedAt.current = performance.now();
    if (listening) dictation.stop();
    else dictation.start(startOptions);
  };

  /** Start listening (no toggle): the composer's "talk to Jarvis" button. */
  const begin = () => {
    if (dictation.state === "unsupported") return setNote(unsupportedNote());
    setNote(null);
    if (!busy) dictation.start(startOptions);
  };

  const release = () => {
    if (listening && performance.now() - pressedAt.current > HOLD_THRESHOLD_MS) dictation.stop();
  };

  const handlers = {
    // Every pointer (touch, pen and mouse) starts on pointer-down, so holding the button talks and
    // letting go sends. A mouse used to start on click, i.e. only after it was let go, so "hold to
    // talk" with a mouse began listening when the user had finished speaking.
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Keep the release on this button. Touch captures implicitly; a mouse does not, and the
      // composer's status line can move the button out from under a held mouse.
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Not an active pointer (synthetic event): nothing to capture.
      }
      setHolding(!listening);
      toggle();
    },
    onPointerUp: () => {
      pointerUpAt.current = performance.now();
      setHolding(false);
      release();
    },
    onPointerCancel: () => {
      setHolding(false);
      release();
    },
    // Keyboard and assistive-technology activation. The click that ends a pointer press was
    // already handled on pointer-down (older Safari's click carries no pointerType, hence the time).
    onClick: (e: MouseEvent) => {
      const type = (e.nativeEvent as globalThis.PointerEvent).pointerType;
      const fromPointer = type === "mouse" || type === "touch" || type === "pen" || (e.detail > 0 && performance.now() - pointerUpAt.current < POINTER_CLICK_MS);
      if (!fromPointer) toggle();
    },
  };

  return { dictation, listening, holding: holding && listening, busy, message: note ?? dictation.error, handlers, begin, stop: dictation.stop };
}
