import { createStore } from "../../shared/lib/createStore";

/** Only one SpeechRecognition session can own the mic; push-to-talk wins over the wake word. */
export type MicOwner = "dictation" | "wake" | null;
export const micOwner = createStore<MicOwner>(null);
