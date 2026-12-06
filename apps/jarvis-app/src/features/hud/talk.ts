import { createStore } from "../../shared/lib/createStore";

/** Bumped to ask the HUD's composer for a voice turn (a tap on the core). */
export const hudTalkRequest = createStore(0);
export const requestHudTalk = () => hudTalkRequest.set((n) => n + 1);
