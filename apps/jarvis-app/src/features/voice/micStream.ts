/**
 * The page's one microphone MediaStream, shared by reference count. Speech recognition owns
 * its own audio inside the browser; anything that needs raw samples (the voice pill's levels)
 * acquires this stream instead of calling getUserMedia, so a page never opens two.
 */
let stream: Promise<MediaStream> | null = null;
let users = 0;

/**
 * Voice processing on: echo cancellation keeps Jarvis's reply (played by this page) out of the
 * recording, noise suppression and gain control keep fan hum and distance from reaching the
 * transcriber. Mono, since the transcriber takes one channel and stereo doubles the work.
 */
const ANDROID_APP = typeof navigator !== "undefined" && /JarvisAndroid\//.test(navigator.userAgent);
/**
 * In the Android app, echo cancellation switches the phone into call mode: Jarvis then sounds like
 * a phone call and the volume keys stop working on it. There the mic opens without it (the echo
 * guard still keeps Jarvis's own voice from being taken as speech).
 */
export const MIC_CONSTRAINTS: MediaTrackConstraints = { echoCancellation: !ANDROID_APP, noiseSuppression: true, autoGainControl: true, channelCount: 1 };

export const isMicStreamSupported = (): boolean => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

/** Resolves with the shared stream. Every call must be paired with one releaseMic(). */
export function acquireMic(): Promise<MediaStream> {
  users += 1;
  if (!stream) {
    const opening = navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS, video: false });
    // A refusal must not stick: the next acquire asks again.
    opening.catch(() => {
      if (stream === opening) stream = null;
    });
    stream = opening;
  }
  return stream;
}

/** Drops one reference; the last one stops the tracks (the browser's mic indicator goes off). */
export function releaseMic(): void {
  users = Math.max(0, users - 1);
  if (users > 0 || !stream) return;
  const closing = stream;
  stream = null;
  closing.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => undefined);
}
