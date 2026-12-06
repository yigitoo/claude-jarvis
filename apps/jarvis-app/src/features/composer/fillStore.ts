import { createStore } from "../../shared/lib/createStore";

/** A request to put text into the composer whose draftKey matches (a starter, "Ask Jarvis"). */
export const composerFill = createStore<{ draftKey: string; text: string; n: number } | null>(null);

let n = 0;
export function fillComposer(draftKey: string, text: string): void {
  composerFill.set({ draftKey, text, n: ++n });
}
