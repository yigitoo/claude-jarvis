import { desktopBridge, isDesktopShell } from "../../shared/lib/desktopShell";

/**
 * What to tell the user when speech input fails, by error code. Web Speech codes plus the
 * daemon engine's own ("transcription-failed"). Inside the desktop app the microphone is a
 * system permission, not a browser site setting, so the advice differs there.
 */
export type SpeechErrorCode =
  | "not-allowed"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "language-not-supported"
  | "service-not-allowed"
  | "transcription-failed"
  | (string & {});

export interface SpeechError {
  code: SpeechErrorCode;
  message: string;
}

const COMMON: Record<string, string> = {
  "no-speech": "Didn't catch that. Try again a little closer.",
  "audio-capture": "No microphone found.",
  "mic-silent": "The microphone sent only silence. Check that it isn't muted or used by another app, then try again.",
  network: "Speech recognition needs a network connection on this device.",
  "language-not-supported": "This language isn't supported for dictation here.",
  "transcription-failed": "Your computer couldn't transcribe that. Try again, or type instead.",
};

const BROWSER: Record<string, string> = {
  "not-allowed": "Microphone access is off. Allow it in your browser's site settings, or type instead.",
  "service-not-allowed": "Dictation isn't available here. Type instead, or open Jarvis in the browser.",
};

const MAC_MIC_ADVICE = "Microphone access is off. Allow Jarvis in System Settings > Privacy & Security > Microphone, or type instead.";
const OTHER_MIC_ADVICE = "Microphone access is off. Check that a microphone is connected and that your system's privacy settings allow Jarvis to use it, or type instead.";


const DESKTOP: Record<string, string> = {
  "service-not-allowed": "Dictation isn't available in this window yet. Type instead.",
};

export const GENERIC_SPEECH_ERROR = "Dictation stopped unexpectedly.";

export function speechErrorMessage(code: SpeechErrorCode): string {
  if (code === "not-allowed" && isDesktopShell()) return desktopBridge()?.platform === "macos" ? MAC_MIC_ADVICE : OTHER_MIC_ADVICE;
  const shell = isDesktopShell() ? DESKTOP : BROWSER;
  return shell[code] ?? COMMON[code] ?? GENERIC_SPEECH_ERROR;
}

export const speechError = (code: SpeechErrorCode, message = speechErrorMessage(code)): SpeechError => ({ code, message });

/** Shown when no engine can take speech here at all. */
export function unsupportedNote(): string {
  return isDesktopShell()
    ? "Voice input needs speech-to-text on your computer. Run `jarvis speech status` there to set it up, or type instead."
    : "Voice input isn't available in this browser. Typing works everywhere; on iPhone you can also use the keyboard's dictation key.";
}

/** getUserMedia's DOMException names as speech error codes. */
export function micErrorCode(e: unknown): SpeechErrorCode {
  const name = e instanceof DOMException || e instanceof Error ? e.name : "";
  return name === "NotAllowedError" || name === "SecurityError" ? "not-allowed" : "audio-capture";
}
