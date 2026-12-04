// Minimal typings: the Web Speech API is not in every TS DOM lib.
interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  length: number;
  [i: number]: RecognitionAlternative;
}
export interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecognitionResult };
}
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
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

export const isRecognitionSupported = (): boolean => getCtor() !== null;

export function createRecognition(lang: string, continuous: boolean): Recognition | null {
  const Ctor = getCtor();
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = lang;
  r.continuous = continuous;
  r.interimResults = true;
  r.maxAlternatives = 1;
  return r;
}

/** Split one result event into final chunks and the live interim text. */
export function readResults(e: RecognitionEvent): { finals: string[]; interim: string } {
  const finals: string[] = [];
  let interim = "";
  for (let i = e.resultIndex; i < e.results.length; i++) {
    const res = e.results[i];
    const text = res?.[0]?.transcript ?? "";
    if (res?.isFinal) finals.push(text.trim());
    else interim += text;
  }
  return { finals, interim };
}

export const RECOGNITION_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is off. Allow it in your browser's site settings, or type instead.",
  "no-speech": "Didn't catch that. Try again a little closer.",
  "audio-capture": "No microphone found.",
  network: "Speech recognition needs a network connection on this device.",
  "language-not-supported": "This language isn't supported for dictation here.",
  "service-not-allowed": "Dictation isn't available here. Type instead, or open Jarvis in the browser.",
};
export const GENERIC_RECOGNITION_ERROR = "Dictation stopped unexpectedly.";
