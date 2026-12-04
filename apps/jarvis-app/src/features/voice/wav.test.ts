import { describe, expect, it } from "vitest";
import { Downsampler, rms, toInt16 } from "./capture/downsample";
import { durationMs, encodeWav } from "./wav";

const text = (bytes: Uint8Array, at: number) => new TextDecoder().decode(bytes.subarray(at, at + 4));

describe("encodeWav", () => {
  it("writes a canonical 16 kHz mono 16-bit RIFF header", () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768]);
    const wav = encodeWav(samples);
    const view = new DataView(wav.buffer);
    expect(wav.length).toBe(44 + samples.length * 2);
    expect([text(wav, 0), text(wav, 8), text(wav, 12), text(wav, 36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(view.getUint32(4, true)).toBe(wav.length - 8);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(28, true)).toBe(32000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
  });

  it("stores the samples little-endian, unchanged", () => {
    const samples = Int16Array.from([123, -456, 32767, -32768]);
    const view = new DataView(encodeWav(samples).buffer);
    expect(Array.from(samples, (_, i) => view.getInt16(44 + i * 2, true))).toEqual(Array.from(samples));
  });

  it("encodes silence and measures duration", () => {
    expect(encodeWav(new Int16Array(0)).length).toBe(44);
    expect(durationMs(new Int16Array(8000))).toBe(500);
  });
});

describe("capture maths", () => {
  it("downsamples 48 kHz to 16 kHz across uneven blocks without drift", () => {
    const down = new Downsampler(48000, 16000);
    let out = 0;
    for (let i = 0; i < 375; i++) out += down.push(new Float32Array(128).fill(0.5)).length;
    expect(out).toBe(16000);
  });

  it("handles a fractional ratio (44.1 kHz) and keeps the level", () => {
    const down = new Downsampler(44100, 16000);
    const chunks = Array.from({ length: 100 }, () => down.push(new Float32Array(441).fill(0.25)));
    const total = chunks.reduce((n, c) => n + c.length, 0);
    expect(Math.abs(total - 16000)).toBeLessThanOrEqual(1);
    expect(chunks[5]?.[3]).toBeCloseTo(0.25, 6);
  });

  it("clips to 16-bit and measures RMS", () => {
    expect(Array.from(toInt16(Float32Array.from([0, 1, -1, 2, -2])))).toEqual([0, 32767, -32768, 32767, -32768]);
    expect(rms(new Float32Array(4).fill(-0.5))).toBeCloseTo(0.5);
    expect(rms(new Float32Array(0))).toBe(0);
  });
});
