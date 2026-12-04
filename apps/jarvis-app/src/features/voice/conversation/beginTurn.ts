import { primeAudio } from "../tts/audioOut";
import { speaker } from "../tts/speaker";
import { wakeState } from "../wakeStore";

/**
 * The user pressed to talk: barge in on any reply being spoken, and (inside this gesture)
 * unlock audio so the coming reply may play on iOS Safari.
 */
export function beginVoiceTurn(): void {
  speaker.cancel();
  primeAudio();
}

// "Jarvis, ..." heard while Jarvis talks interrupts it too.
wakeState.subscribe(() => {
  if (wakeState.get() === "heard") speaker.cancel();
});
