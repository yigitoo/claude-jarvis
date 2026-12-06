import { createStore } from "../../shared/lib/createStore";
import type { WakeState } from "./useWakeWord";

export const wakeState = createStore<WakeState>("off");

/** Set by the desktop app's tray ("Pause listening"); pauses the wake word without turning it off. */
export const wakePausedByShell = createStore(false);

/**
 * Another window (the desktop pill, for the talk key) is recording. The wake word pauses so the
 * same words are not transcribed twice, by two recognizers, and sent as two requests.
 */
export const micBusyElsewhere = createStore(false);
