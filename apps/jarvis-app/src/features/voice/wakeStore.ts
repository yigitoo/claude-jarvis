import { createStore } from "../../shared/lib/createStore";
import type { WakeState } from "./useWakeWord";

export const wakeState = createStore<WakeState>("off");

/** Set by the desktop app's tray ("Pause listening"); pauses the wake word without turning it off. */
export const wakePausedByShell = createStore(false);
