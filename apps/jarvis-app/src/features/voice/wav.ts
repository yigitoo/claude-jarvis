import { SPEECH_RATE } from "./capture/downsample";

const HEADER_BYTES = 44;

/** 16-bit mono PCM as a canonical RIFF/WAVE file (what POST /v1/speech/transcriptions takes). */
export function encodeWav(samples: Int16Array, sampleRate: number = SPEECH_RATE): Uint8Array<ArrayBuffer> {
  const dataBytes = samples.length * 2;
  const out = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(out.buffer);
  const ascii = (at: number, text: string) => [...text].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(HEADER_BYTES + i * 2, samples[i] ?? 0, true);
  return out;
}

/** Duration of `samples` at `sampleRate`, ms. */
export const durationMs = (samples: Int16Array, sampleRate: number = SPEECH_RATE): number => Math.round((samples.length / sampleRate) * 1000);
