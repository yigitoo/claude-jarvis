import workletUrl from "./capture/pcmWorklet.ts?worker&url";
import type { CaptureMessage } from "./capture/pcmWorklet";
import { SILENT_DB } from "./pill/autoLevel";
import { acquireMic, isMicStreamSupported, releaseMic } from "./micStream";

/**
 * The page's one capture graph: micStream's shared stream -> an AudioWorklet that emits 16 kHz
 * mono PCM and a loudness meter (dBFS). The voice pill reads the meter; the daemon speech
 * engine records the PCM. Shared by reference count like the stream under it.
 */
export interface Recording {
  /** Ends the recording and returns everything captured since record(). */
  stop(): Int16Array;
  cancel(): void;
}

export interface Capture {
  /** The latest loudness, dBFS (SILENT_DB before the first meter). */
  meterDb(): number;
  record(): Recording;
}

export const isCaptureSupported = (): boolean =>
  isMicStreamSupported() && typeof AudioContext !== "undefined" && typeof AudioWorkletNode !== "undefined";

interface Graph {
  capture: Capture;
  close(): void;
}

let graph: Promise<Graph> | null = null;

let users = 0;

function concat(chunks: Int16Array[]): Int16Array {
  const out = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function build(): Promise<Graph> {
  const stream = await acquireMic().catch((e: unknown) => {
    releaseMic();
    throw e;
  });
  const ctx = new AudioContext();
  try {
    // Capture only, nothing audible is played; a capturing page may resume without a gesture.
    void ctx.resume().catch(() => undefined);
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, "jarvis-pcm", { numberOfOutputs: 1 });
    const source = ctx.createMediaStreamSource(stream);
    // A silent path to the destination keeps the node pulled in every browser.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(node).connect(mute).connect(ctx.destination);
    let db = SILENT_DB;
    const sinks = new Set<Int16Array[]>();
    node.port.onmessage = ({ data }: MessageEvent<CaptureMessage>) => {
      if (data.type === "meter") db = data.db;
      else sinks.forEach((sink) => sink.push(data.samples));
    };
    const capture: Capture = {
      meterDb: () => db,
      record() {
        const chunks: Int16Array[] = [];
        sinks.add(chunks);
        return {
          stop: () => {
            sinks.delete(chunks);
            return concat(chunks);
          },
          cancel: () => void sinks.delete(chunks),
        };
      },
    };
    return {
      capture,
      close: () => {
        node.port.onmessage = null;
        source.disconnect();
        void ctx.close().catch(() => undefined);
        releaseMic();
      },
    };
  } catch (e) {
    void ctx.close().catch(() => undefined);
    releaseMic();
    throw e;
  }
}

/** Resolves with the shared capture. Every call must be paired with one releaseCapture(). */
export function acquireCapture(): Promise<Capture> {
  users += 1;
  if (!graph) {
    const opening = build();
    // A refusal must not stick: the next acquire asks again.
    opening.catch(() => {
      if (graph === opening) graph = null;
    });
    graph = opening;
  }
  return graph.then((g) => g.capture);
}

/** Drops one reference; the last one closes the graph and the mic. */
export function releaseCapture(): void {
  users = Math.max(0, users - 1);
  if (users > 0 || !graph) return;
  const closing = graph;
  graph = null;
  closing.then((g) => g.close()).catch(() => undefined);
}
