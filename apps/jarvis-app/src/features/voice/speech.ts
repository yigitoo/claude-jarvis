import { useCallback, useEffect, useRef, useState } from "react";

// Minimal typings: the Web Speech API is not in every TS DOM lib.
interface RecognitionAlternative { transcript: string }
interface RecognitionResult { isFinal: boolean; length: number; [i: number]: RecognitionAlternative }
interface RecognitionEvent { resultIndex: number; results: { length: number; [i: number]: RecognitionResult } }
interface RecognitionErrorEvent { error: string }
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechRecognitionSupported = (): boolean => getCtor() !== null;

export type MicState = "unsupported" | "idle" | "listening" | "denied" | "error";

export interface UseDictation {
  state: MicState;
  /** Live, not-yet-final words. */
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
}

const errorText: Record<string, string> = {
  "no-speech": "Didn't catch that. Try again a little closer.",
  "audio-capture": "No microphone found.",
  network: "Speech recognition needs a network connection on this device.",
  "language-not-supported": "This language isn't supported for dictation here.",
  "service-not-allowed": "Dictation isn't available in this mode. Type instead, or open Jarvis in the browser.",
};

/**
 * Push-to-talk dictation. Final text is handed to onFinal as it is recognized;
 * interim words are exposed for a live preview. Nothing is sent anywhere by this hook:
 * the browser's recognizer may use a cloud service (see README).
 */
export function useDictation(lang: string, onFinal: (text: string) => void): UseDictation {
  const [state, setState] = useState<MicState>(() => (getCtor() ? "idle" : "unsupported"));
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => {
      setError(null);
      setState("listening");
    };
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res?.[0]?.transcript ?? "";
        if (res?.isFinal) onFinalRef.current(text.trim());
        else live += text;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      if (e.error === "not-allowed") {
        setState("denied");
        setError("Microphone access is off. Allow it in your browser's site settings, or type instead.");
        return;
      }
      setState("error");
      setError(errorText[e.error] ?? "Dictation stopped unexpectedly.");
    };
    r.onend = () => {
      setInterim("");
      setState((s) => (s === "listening" ? "idle" : s));
      rec.current = null;
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      setState("error");
      setError("Couldn't start the microphone.");
    }
  }, [lang]);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  return { state, interim, error, start, stop };
}

/** Speak text with the system voice that best matches the language. */
export function speak(text: string, lang: string): void {
  if (typeof speechSynthesis === "undefined" || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 2000));
  u.lang = lang;
  const base = lang.split("-")[0] ?? lang;
  const voice = speechSynthesis.getVoices().find((v) => v.lang === lang) ?? speechSynthesis.getVoices().find((v) => v.lang.startsWith(base));
  if (voice) u.voice = voice;
  u.rate = 1.02;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export function vibrate(pattern: number | number[]): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }
}
