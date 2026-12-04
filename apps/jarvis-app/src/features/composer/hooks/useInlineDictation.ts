import { useRef } from "react";
import type { VoicePhase } from "../../voice/voiceMode";

/**
 * Whether the composer keeps its field for dictation into it (the mic button), rather than
 * putting the voice pill on stage. True while that dictation listens or transcribes, and
 * through the brief done / failed phases that end it, so the field never flashes away.
 */
export function useInlineDictation(busy: boolean, talking: boolean, phase: VoicePhase): boolean {
  const inline = useRef(false);
  const ending = phase === "done" || phase === "failed";
  if (busy) inline.current = !talking;
  else if (!ending) inline.current = false;
  return inline.current && (busy || ending);
}
