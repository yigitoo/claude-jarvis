import { unsupportedAudio } from "./errors.js";

export interface WavInfo {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  durationMs: number;
}

const RIFF_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const FMT_MIN_BYTES = 16;

const ascii = (b: Uint8Array, at: number): string => String.fromCharCode(b[at] ?? 0, b[at + 1] ?? 0, b[at + 2] ?? 0, b[at + 3] ?? 0);

/** Reads a RIFF/WAVE header (fmt + data chunks). Throws a 415 problem for anything else. */
export function parseWav(bytes: Uint8Array): WavInfo {
  if (bytes.length < RIFF_HEADER_BYTES || ascii(bytes, 0) !== "RIFF" || ascii(bytes, 8) !== "WAVE") throw unsupportedAudio("Body must be a RIFF/WAVE file (audio/wav).");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fmt: Omit<WavInfo, "durationMs"> | null = null;
  let blockAlign = 0;
  for (let at = RIFF_HEADER_BYTES; at + CHUNK_HEADER_BYTES <= bytes.length; ) {
    const id = ascii(bytes, at);
    const size = view.getUint32(at + 4, true);
    const body = at + CHUNK_HEADER_BYTES;
    if (id === "fmt " && size >= FMT_MIN_BYTES && body + FMT_MIN_BYTES <= bytes.length) {
      fmt = { channels: view.getUint16(body + 2, true), sampleRate: view.getUint32(body + 4, true), bitsPerSample: view.getUint16(body + 14, true) };
      blockAlign = view.getUint16(body + 12, true);
    } else if (id === "data") {
      if (!fmt || fmt.sampleRate === 0 || blockAlign === 0) break;
      // Streaming writers leave the data size at 0 or 0xFFFFFFFF; fall back to what was sent.
      const dataBytes = Math.min(size, bytes.length - body);
      return { ...fmt, durationMs: Math.round((dataBytes / blockAlign / fmt.sampleRate) * 1000) };
    }
    at = body + size + (size % 2);
  }
  throw unsupportedAudio("WAV file has no readable fmt/data chunks.");
}

/** Minimal 16-bit PCM WAV encoder (tests). */
export function encodeWav(samples: Int16Array, sampleRate = 16_000): Uint8Array {
  const dataBytes = samples.length * 2;
  const out = new Uint8Array(44 + dataBytes);
  const v = new DataView(out.buffer);
  const put = (at: number, s: string): void => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  put(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  put(8, "WAVE");
  put(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  put(36, "data");
  v.setUint32(40, dataBytes, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, s, true));
  return out;
}

/** Byte ranges of the fmt body and the data body of a WAV file. */
function wavChunks(bytes: Uint8Array): { fmt: Uint8Array; data: Uint8Array } {
  parseWav(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fmt: Uint8Array | null = null;
  for (let at = RIFF_HEADER_BYTES; at + CHUNK_HEADER_BYTES <= bytes.length; ) {
    const id = ascii(bytes, at);
    const size = view.getUint32(at + 4, true);
    const body = at + CHUNK_HEADER_BYTES;
    if (id === "fmt ") fmt = bytes.subarray(body, body + size);
    else if (id === "data" && fmt) return { fmt, data: bytes.subarray(body, Math.min(body + size, bytes.length)) };
    at = body + size + (size % 2);
  }
  throw unsupportedAudio("WAV file has no readable fmt/data chunks.");
}

/** Joins WAV files with the same format into one (e.g. one file per spoken sentence). */
export function concatWav(parts: readonly Uint8Array[]): Uint8Array {
  if (parts.length === 0) throw unsupportedAudio("Nothing to join.");
  const chunks = parts.map(wavChunks);
  const fmt = chunks[0]!.fmt;
  if (chunks.some((c) => c.fmt.length !== fmt.length || c.fmt.some((b, i) => b !== fmt[i]))) throw unsupportedAudio("WAV parts have different formats.");
  const dataBytes = chunks.reduce((n, c) => n + c.data.length, 0);
  const out = new Uint8Array(RIFF_HEADER_BYTES + CHUNK_HEADER_BYTES + fmt.length + CHUNK_HEADER_BYTES + dataBytes + (dataBytes % 2));
  const v = new DataView(out.buffer);
  const put = (at: number, s: string): void => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  put(0, "RIFF");
  v.setUint32(4, out.length - 8, true);
  put(8, "WAVE");
  put(12, "fmt ");
  v.setUint32(16, fmt.length, true);
  out.set(fmt, 20);
  const dataAt = 20 + fmt.length;
  put(dataAt, "data");
  v.setUint32(dataAt + 4, dataBytes, true);
  let at = dataAt + CHUNK_HEADER_BYTES;
  for (const c of chunks) {
    out.set(c.data, at);
    at += c.data.length;
  }
  return out;
}
