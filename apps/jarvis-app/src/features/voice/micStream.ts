/**
 * The page's one microphone MediaStream, shared by reference count. Speech recognition owns
 * its own audio inside the browser; anything that needs raw samples (the voice pill's levels)
 * acquires this stream instead of calling getUserMedia, so a page never opens two.
 */
let stream: Promise<MediaStream> | null = null;
let users = 0;

const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

export const isMicStreamSupported = (): boolean => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

/** Resolves with the shared stream. Every call must be paired with one releaseMic(). */
export function acquireMic(): Promise<MediaStream> {
  users += 1;
  if (!stream) {
    const opening = navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: false });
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
