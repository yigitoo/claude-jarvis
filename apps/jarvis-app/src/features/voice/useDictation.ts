import { useCallback, useEffect, useRef, useState } from "react";
import { createRecognition, GENERIC_RECOGNITION_ERROR, isRecognitionSupported, readResults, RECOGNITION_ERRORS, type Recognition } from "./recognition";
import { micOwner } from "./micLock";
import { useListeningSignal } from "./useListeningSignal";
import { onVoiceStop } from "./voiceMode";

export type MicState = "unsupported" | "idle" | "listening" | "denied" | "error";

export interface Dictation {
  state: MicState;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

/**
 * Push-to-talk dictation. Final phrases go to onFinal; interim words are exposed for preview.
 * The browser's recognizer may use a cloud service; see README "Privacy".
 */
export function useDictation(lang: string, onFinal: (text: string) => void): Dictation {
  const [state, setState] = useState<MicState>(() => (isRecognitionSupported() ? "idle" : "unsupported"));
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => () => rec.current?.abort(), []);
  // Tapping the voice pill stops dictation like the mic button does.
  useEffect(() => onVoiceStop(() => rec.current?.stop()), []);
  useListeningSignal(state === "listening");

  const fail = useCallback((code: string) => {
    if (code === "aborted") return;
    setState(code === "not-allowed" ? "denied" : "error");
    setError(RECOGNITION_ERRORS[code] ?? GENERIC_RECOGNITION_ERROR);
  }, []);

  const start = useCallback(() => {
    rec.current?.abort();
    const r = createRecognition(lang, true);
    if (!r) return;
    micOwner.set("dictation");
    r.onstart = () => {
      setError(null);
      setState("listening");
    };
    r.onresult = (e) => {
      const { finals, interim: live } = readResults(e);
      finals.filter(Boolean).forEach((t) => onFinalRef.current(t));
      setInterim(live);
    };
    r.onerror = (e) => fail(e.error);
    r.onend = () => {
      setInterim("");
      setState((s) => (s === "listening" ? "idle" : s));
      rec.current = null;
      micOwner.set(null);
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      fail("start");
    }
  }, [lang, fail]);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { state, interim, error, start, stop };
}
