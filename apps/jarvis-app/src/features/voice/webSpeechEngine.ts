import { once, type SpeechEngine } from "./engine";
import { micOwner } from "./micLock";
import { createRecognition, createResultReader } from "./recognition";
import { speechError } from "./speechErrors";

/** The browser's Web Speech recognizer as a SpeechEngine (continuous, with interim results). */
export const webSpeechEngine: SpeechEngine = {
  id: "web-speech",
  start(lang, h) {
    const r = createRecognition(lang, true);
    const end = once(() => {
      if (micOwner.get() === "dictation") micOwner.set(null);
      h.onEnd();
    });
    if (!r) {
      h.onError(speechError("service-not-allowed"));
      end();
      return { stop: () => undefined, abort: () => undefined };
    }
    micOwner.set("dictation");
    r.onstart = () => h.onListening();
    const read = createResultReader();
    r.onresult = (e) => {
      // Each final once: a re-sent result must not be typed into the composer twice.
      const { finals, interim } = read(e);
      finals.filter(Boolean).forEach((t) => h.onFinal(t));
      h.onPartial(interim);
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") h.onError(speechError(e.error));
    };
    r.onend = () => {
      h.onPartial("");
      end();
    };
    try {
      r.start();
    } catch {
      h.onError(speechError("start"));
      end();
    }
    return { stop: () => r.stop(), abort: () => r.abort() };
  },
};
