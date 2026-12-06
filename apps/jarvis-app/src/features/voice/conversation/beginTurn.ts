import { primeAudio } from "../tts/audioOut";
import { speaker } from "../tts/speaker";
import { micOwner } from "../micLock";

/**
 * The user pressed to talk: barge in on any reply being spoken, and (inside this gesture)
 * unlock audio so the coming reply may play on iOS Safari.
 */
export function beginVoiceTurn(): void {
  speaker.cancel();
  primeAudio();
}

// Any other way into the mic in this window (a talk key driving the engine directly) barges in
// too. "Jarvis, ..." heard while Jarvis talks barges in inside the wake session, before the
// command runs, so a spoken quick answer is not cancelled right after it starts.
micOwner.subscribe(() => {
  if (micOwner.get() === "dictation") speaker.cancel();
});
