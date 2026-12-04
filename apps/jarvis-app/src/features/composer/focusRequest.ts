import { createStore } from "../../shared/lib/createStore";

const requests = createStore(0);

/** Ask the on-screen primary composer to take focus (desktop "New command", HUD shown). */
export const requestComposerFocus = (): void => requests.set((n) => n + 1);

export const useComposerFocusRequests = requests.use;
