import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeechSession } from "./engine";
import type { SpeechError } from "./speechErrors";
import { useListeningSignal } from "./useListeningSignal";
import { useSpeechEngine } from "./useSpeechEngine";
import { dispatchVoice, onVoiceStop } from "./voiceMode";

export type MicState = "unsupported" | "idle" | "listening" | "transcribing" | "denied" | "error";

export interface Dictation {
  state: MicState;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

/**
 * Push-to-talk dictation on the current speech engine (engine.ts): final phrases go to
 * onFinal, interim words are exposed for preview. With the daemon engine the text arrives
 * once, after a "transcribing" step; see README "Privacy" for where audio goes.
 */
export function useDictation(lang: string, onFinal: (text: string) => void): Dictation {
  const engine = useSpeechEngine();
  const [phase, setPhase] = useState<Exclude<MicState, "unsupported">>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const session = useRef<SpeechSession | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => () => session.current?.abort(), []);
  // Tapping the voice pill finishes dictation like the mic button does.
  useEffect(() => onVoiceStop(() => session.current?.stop()), []);
  useListeningSignal(phase === "listening", phase === "transcribing");

  const fail = useCallback((e: SpeechError) => {
    setPhase(e.code === "not-allowed" ? "denied" : "error");
    setError(e.message);
    dispatchVoice({ type: "fail", message: e.message });
  }, []);

  const start = useCallback(() => {
    if (!engine) return;
    session.current?.abort();
    setError(null);
    const own = engine.start(lang, {
      onListening: () => setPhase("listening"),
      onPartial: setInterim,
      onFinal: (t) => onFinalRef.current(t),
      onTranscribing: () => setPhase("transcribing"),
      onError: fail,
      onEnd: () => {
        setInterim("");
        setPhase((p) => (p === "listening" || p === "transcribing" ? "idle" : p));
        if (session.current === own) session.current = null;
      },
    });
    // onEnd may already have run (no recognizer); only keep a live session.
    session.current = own;
  }, [engine, lang, fail]);

  const stop = useCallback(() => session.current?.stop(), []);

  return { state: engine ? phase : "unsupported", interim, error, start, stop };
}
