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

/**
 * Like readResults, but each final result is returned once. Chrome on Android (and some desktop
 * builds after a network hiccup) re-sends results it already finalized, with a resultIndex that
 * points back at them; without this the same phrase was handled twice.
 */
export function createResultReader(): (e: RecognitionEvent) => { finals: string[]; interim: string } {
  const seen = new Map<number, string>();
  return (e) => {
    const finals: string[] = [];
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const text = res?.[0]?.transcript ?? "";
      if (!res?.isFinal) {
        interim += text;
        continue;
      }
      const final = text.trim();
      if (seen.get(i) === final) continue;
      seen.set(i, final);
      finals.push(final);
    }
    return { finals, interim };
  };
}
