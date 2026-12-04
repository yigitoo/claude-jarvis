// In-page fakes for the voice conversation: a recognizer that hears window.__transcript, a
// speechSynthesis that records what it was asked to say, and a counter of Web Audio playback.
// They run as Playwright init scripts (serialized), so each is self-contained.

/** SpeechRecognition that reports window.__transcript as a final phrase, then waits for stop(). */
export function fakeRecognizer() {
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() {
      window.__recognizerStarts = (window.__recognizerStarts ?? 0) + 1;
      setTimeout(() => this.onstart?.(), 10);
      setTimeout(() => {
        const text = window.__transcript;
        if (text) this.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: text } } } });
      }, 60);
    }
    stop() {
      setTimeout(() => this.onend?.(), 10);
    }
    abort() {
      this.stop();
    }
  };
}

/** speechSynthesis stand-in: each utterance "speaks" for 40 ms per character; records text, lang, voice and rate. */
export function fakeSpeechSynthesis() {
  const spoken = [];
  window.__spoken = spoken;
  window.__cancels = 0;
  const voices = [
    { voiceURI: "Yelda", name: "Yelda", lang: "tr-TR", localService: true, default: false },
    { voiceURI: "Yelda (Enhanced)", name: "Yelda (Enhanced)", lang: "tr-TR", localService: true, default: false },
    { voiceURI: "Google Türkçe", name: "Google Türkçe", lang: "tr-TR", localService: false, default: false },
    { voiceURI: "Samantha", name: "Samantha", lang: "en-US", localService: true, default: true },
    { voiceURI: "Daniel (Enhanced)", name: "Daniel (Enhanced)", lang: "en-GB", localService: true, default: false },
  ];
  let timer = null;
  let queue = [];
  const next = () => {
    const u = queue.shift();
    if (!u) return;
    if (u.text.trim()) spoken.push({ text: u.text, lang: u.lang, voice: u.voice?.name ?? null, rate: u.rate });
    timer = setTimeout(() => {
      timer = null;
      u.onend?.({});
      next();
    }, Math.max(20, 40 * u.text.length));
  };
  const synth = {
    get speaking() {
      return timer !== null;
    },
    getVoices: () => voices,
    speak(u) {
      queue.push(u);
      if (!timer) next();
    },
    cancel() {
      window.__cancels++;
      clearTimeout(timer);
      timer = null;
      queue = [];
    },
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
      this.lang = "";
      this.rate = 1;
      this.volume = 1;
      this.voice = null;
    }
  };
}

/** Counts Web Audio buffers started (Kokoro WAVs) and stopped early (barge-in). */
export function countWebAudio() {
  window.__wavsStarted = 0;
  window.__wavsStopped = 0;
  const start = AudioBufferSourceNode.prototype.start;
  const stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if ((this.buffer?.duration ?? 0) > 0.05) window.__wavsStarted++;
    return start.apply(this, args);
  };
  AudioBufferSourceNode.prototype.stop = function (...args) {
    if ((this.buffer?.duration ?? 0) > 0.05) window.__wavsStopped++;
    return stop.apply(this, args);
  };
}

/** The computer's speech-to-text "not ready": the (faked) Web Speech recognizer is used. */
export async function useWebSpeech(ctx) {
  await ctx.route("**/v1/speech/status", (route) => route.fulfill({ json: { enabled: true, ready: false, engine: null, engines: [], models: [] } }));
}
