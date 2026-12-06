/**
 * The sentence queue: Kokoro audio for sentence i plays while sentence i+1 is synthesized, the
 * WAVs play strictly in order, and a sentence that cannot be fetched or played is spoken by
 * speechSynthesis instead. Aborting the signal stops it between or during sentences.
 */
export interface QueueDeps {
  /** WAV bytes for one sentence from the computer. */
  fetchAudio(text: string, signal: AbortSignal): Promise<ArrayBuffer>;
  /** Plays one WAV; resolves when it ends (or the signal aborts). */
  playAudio(audio: ArrayBuffer, signal: AbortSignal): Promise<void>;
  /** speechSynthesis for one sentence; resolves when it ends (or the signal aborts). */
  speakFallback(text: string, signal: AbortSignal): Promise<void>;
  /** The fetch error means the computer can't speak at all now: skip it for the rest. */
  isDaemonDown(e: unknown): boolean;
  /** Sentence i starts being heard now (captions follow it). */
  onSentence?(i: number): void;
}

export async function playSentences(sentences: readonly string[], deps: QueueDeps, signal: AbortSignal, useDaemon: boolean): Promise<void> {
  let daemon = useDaemon;
  const request = (i: number): Promise<ArrayBuffer> => {
    const p = deps.fetchAudio(sentences[i]!, signal);
    p.catch(() => undefined); // handled when awaited; never an unhandled rejection
    return p;
  };
  let next: Promise<ArrayBuffer> | null = daemon && sentences.length > 0 ? request(0) : null;

  for (let i = 0; i < sentences.length; i++) {
    if (signal.aborted) return;
    const text = sentences[i]!;
    let audio: ArrayBuffer | null = null;
    if (next) {
      try {
        audio = await next;
      } catch (e) {
        if (signal.aborted) return;
        if (deps.isDaemonDown(e)) daemon = false;
      }
    }
    // Prefetch: one sentence ahead, requested as soon as this one is in hand.
    next = daemon && i + 1 < sentences.length ? request(i + 1) : null;
    if (signal.aborted) return;
    deps.onSentence?.(i);
    if (audio) {
      try {
        await deps.playAudio(audio, signal);
        continue;
      } catch {
        if (signal.aborted) return;
      }
    }
    await deps.speakFallback(text, signal).catch(() => undefined);
  }
}
