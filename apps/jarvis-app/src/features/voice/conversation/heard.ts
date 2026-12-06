import { createStore } from "../../../shared/lib/createStore";

/** What was just said, as soon as it is transcribed: the HUD shows it before the task exists. */
export const lastHeard = createStore<{ text: string; at: number } | null>(null);
