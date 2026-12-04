import { createStore } from "../../shared/lib/createStore";
import type { WakeState } from "./useWakeWord";

export const wakeState = createStore<WakeState>("off");
