import { primeAudio } from "./tts/audioOut";
import { speaker } from "./tts/speaker";

/**
 * "Read aloud" on a result: the user's own request, from a tap, so audio is unlocked here and
 * the reading happens even with spoken replies off. Uses the same voice and queue as replies.
 */
export function speak(text: string, lang: string): void {
  if (!text) return;
  primeAudio();
  void speaker.speak(text, lang, { explicit: true });
}

export function stopSpeaking(): void {
  speaker.cancel();
}
