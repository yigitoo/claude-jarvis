import { primeAudio } from "../tts/audioOut";
import { speaker } from "../tts/speaker";
import { micOwner } from "../micLock";
import { wakeState } from "../wakeStore";

/**
 * The user pressed to talk: barge in on any reply being spoken, and (inside this gesture)
 * unlock audio so the coming reply may play on iOS Safari.
 */
export function beginVoiceTurn(): void {
  speaker.cancel();
  primeAudio();
}

// Any other way into the mic in this window (a talk key driving the engine directly) barges in
// too, as does "Jarvis, ..." heard while Jarvis talks.
micOwner.subscribe(() => {
  if (micOwner.get() === "dictation") speaker.cancel();
});
wakeState.subscribe(() => {
  if (wakeState.get() === "heard") speaker.cancel();
});
