/**
 * Pure audio helpers shared by the capture worklet and tests: a streaming box-filter
 * downsampler (any rate to 16 kHz mono for speech-to-text), float to 16-bit PCM, and RMS.
 */

/** What the daemon's speech engine expects: 16 kHz mono 16-bit PCM. */
export const SPEECH_RATE = 16000;

/**
 * Streams float samples at `fromRate` down to `toRate`. Each output sample is the mean of the
 * input samples in its window: a box filter, which keeps the voice band (below 8 kHz) and
 * damps what would alias back into it, cheaply enough for the audio thread.
 */
export class Downsampler {
  private readonly ratio: number;
  private boundary: number;
  private position = 0;
  private sum = 0;
  private count = 0;

  constructor(fromRate: number, toRate: number = SPEECH_RATE) {
    this.ratio = Math.max(fromRate / toRate, 1);
    this.boundary = this.ratio;
  }

  push(input: Float32Array): Float32Array {
    const out = new Float32Array(Math.ceil(input.length / this.ratio) + 1);
    let n = 0;
    for (let i = 0; i < input.length; i++) {
      this.sum += input[i] ?? 0;
      this.count += 1;
      this.position += 1;
      if (this.position >= this.boundary) {
        out[n++] = this.sum / this.count;
        this.sum = 0;
        this.count = 0;
        this.boundary += this.ratio;
      }
    }
    // Keep the counters small on long sessions without losing the fractional phase.
    const whole = Math.floor(this.position);
    this.position -= whole;
    this.boundary -= whole;
    return out.subarray(0, n);
  }
}

/** Float [-1, 1] to signed 16-bit PCM, clipped. */
export function toInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const v = Math.max(-1, Math.min(1, input[i] ?? 0));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

/** Root mean square of a block. */
export function rms(input: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < input.length; i++) sum += (input[i] ?? 0) ** 2;
  return input.length ? Math.sqrt(sum / input.length) : 0;
}
