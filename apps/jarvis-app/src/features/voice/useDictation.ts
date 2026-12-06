import { useCallback, useEffect, useRef, useState } from "react";
import { beginVoiceTurn } from "./conversation/beginTurn";
import type { SpeechSession, SpeechStartOptions } from "./engine";
import type { SpeechError } from "./speechErrors";
import { useListeningSignal } from "./useListeningSignal";
import { useSpeechEngine } from "./useSpeechEngine";
import { dispatchVoice, onVoiceAbort, onVoiceStop } from "./voiceMode";

export type MicState = "unsupported" | "idle" | "listening" | "transcribing" | "denied" | "error";

export interface Dictation {
  state: MicState;
  interim: string;
  error: string | null;
  start: (options?: SpeechStartOptions) => void;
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
  useEffect(() => onVoiceAbort(() => session.current?.abort()), []);
  useListeningSignal(phase === "listening", phase === "transcribing");

  const fail = useCallback((e: SpeechError) => {
    setPhase(e.code === "not-allowed" ? "denied" : "error");
    setError(e.message);
    dispatchVoice({ type: "fail", message: e.message });
  }, []);

  const start = useCallback((options?: SpeechStartOptions) => {
    if (!engine) return;
    // Barge-in, and unlock audio for the reply inside this press (iOS Safari).
    beginVoiceTurn();
    session.current?.abort();
    setError(null);
    // A new turn starts clean: a past error must not make the HUD treat this turn as failed.
    setPhase("idle");
    // A replaced session's late events must not touch the new one's state.
    const live: { session: SpeechSession | null; ended: boolean } = { session: null, ended: false };
    const current = () => live.session === null || session.current === live.session;
    live.session = engine.start(lang, {
      onListening: () => current() && setPhase("listening"),
      onPartial: (t) => current() && setInterim(t),
      onFinal: (t) => onFinalRef.current(t),
      onTranscribing: () => current() && setPhase("transcribing"),
      onError: (e) => current() && fail(e),
      onEnd: () => {
        live.ended = true;
        if (!current()) return;
        session.current = null;
        setInterim("");
        setPhase((p) => (p === "listening" || p === "transcribing" ? "idle" : p));
      },
    }, options);
    // onEnd may already have run (no recognizer, mic refused synchronously).
    if (!live.ended) session.current = live.session;
  }, [engine, lang, fail]);

  const stop = useCallback(() => session.current?.stop(), []);

  return { state: engine ? phase : "unsupported", interim, error, start, stop };
}
