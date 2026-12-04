/**
 * AudioWorklet processor for the page's one capture graph (pcmCapture.ts). Runs on the audio
 * thread: downsamples the mic to 16 kHz mono 16-bit PCM, posted every 100 ms, and posts the
 * loudness (RMS as dBFS) about 100 times a second for the voice pill.
 * Bundled on its own by Vite (`?worker&url`), so it is served from the app's origin.
 */
import { loudness } from "../pill/autoLevel";
import { Downsampler, rms, SPEECH_RATE, toInt16 } from "./downsample";

// The AudioWorkletGlobalScope is not in the DOM lib.
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: new () => WorkletProcessor): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
interface WorkletProcessor {
  process(inputs: Float32Array[][]): boolean;
}

export type CaptureMessage = { type: "meter"; db: number } | { type: "pcm"; samples: Int16Array };

const METER_SECONDS = 0.01;
const CHUNK_SAMPLES = SPEECH_RATE / 10;

class PcmProcessor extends AudioWorkletProcessor implements WorkletProcessor {
  private readonly down = new Downsampler(sampleRate, SPEECH_RATE);
  private readonly meterBlock = new Float32Array(Math.round(sampleRate * METER_SECONDS));
  private meterFill = 0;
  private readonly chunk = new Float32Array(CHUNK_SAMPLES);
  private chunkFill = 0;

  process(inputs: Float32Array[][]): boolean {
    const channels = inputs[0];
    const first = channels?.[0];
    if (!channels || !first) return true;
    // Mono: the mean of the channels.
    const mono = channels.length === 1 ? first : first.map((_, i) => channels.reduce((s, c) => s + (c[i] ?? 0), 0) / channels.length);
    this.meter(mono);
    this.collect(this.down.push(mono));
    return true;
  }

  private meter(mono: Float32Array): void {
    for (let i = 0; i < mono.length; i++) {
      this.meterBlock[this.meterFill++] = mono[i] ?? 0;
      if (this.meterFill < this.meterBlock.length) continue;
      this.post({ type: "meter", db: loudness(rms(this.meterBlock)) });
      this.meterFill = 0;
    }
  }

  private collect(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) {
      this.chunk[this.chunkFill++] = samples[i] ?? 0;
      if (this.chunkFill < CHUNK_SAMPLES) continue;
      const pcm = toInt16(this.chunk);
      this.post({ type: "pcm", samples: pcm }, [pcm.buffer]);
      this.chunkFill = 0;
    }
  }

  private post(message: CaptureMessage, transfer: Transferable[] = []): void {
    this.port.postMessage(message, transfer);
  }
}

registerProcessor("jarvis-pcm", PcmProcessor);
