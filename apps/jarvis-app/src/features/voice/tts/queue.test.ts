import { describe, expect, it } from "vitest";
import { ApiError } from "../../../shared/api/errors";
import { playSentences, type QueueDeps } from "./queue";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const wav = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const text = (b: ArrayBuffer) => new TextDecoder().decode(b);

/** A queue whose fetches and playbacks are finished by hand, recording what happened in order. */
function harness() {
  const log: string[] = [];
  const fetches = new Map<string, Deferred<ArrayBuffer>>();
  const plays: Deferred<void>[] = [];
  const deps: QueueDeps = {
    fetchAudio: (t) => {
      log.push(`fetch ${t}`);
      const d = deferred<ArrayBuffer>();
      fetches.set(t, d);
      return d.promise;
    },
    playAudio: (b) => {
      log.push(`play ${text(b)}`);
      const d = deferred<void>();
      plays.push(d);
      return d.promise;
    },
    speakFallback: async (t) => {
      log.push(`browser ${t}`);
    },
    isDaemonDown: (e) => e instanceof ApiError && (e.status === 503 || e.status === 422),
  };
  return { log, fetches, plays, deps };
}

describe("playSentences", () => {
  it("plays in order and prefetches exactly one sentence ahead", async () => {
    const h = harness();
    const done = playSentences(["One.", "Two.", "Three."], h.deps, new AbortController().signal, true);
    expect(h.log).toEqual(["fetch One."]);
    // The second sentence arrives first: it must still wait for the first.
    h.fetches.get("One.")!.resolve(wav("One."));
    await flush();
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "play One."]);
    h.fetches.get("Two.")!.resolve(wav("Two."));
    await flush();
    // Two is in hand but One is still playing: nothing else starts.
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "play One."]);
    h.plays[0]!.resolve();
    await flush();
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "play One.", "fetch Three.", "play Two."]);
    h.fetches.get("Three.")!.resolve(wav("Three."));
    h.plays[1]!.resolve();
    await flush();
    h.plays[2]!.resolve();
    await done;
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "play One.", "fetch Three.", "play Two.", "play Three."]);
  });

  it("speaks only the failed sentence with speechSynthesis after a 502", async () => {
    const h = harness();
    const done = playSentences(["One.", "Two."], h.deps, new AbortController().signal, true);
    h.fetches.get("One.")!.reject(new ApiError("http", "tts_failed", 502));
    await flush();
    h.fetches.get("Two.")!.resolve(wav("Two."));
    await flush();
    h.plays[0]!.resolve();
    await done;
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "browser One.", "play Two."]);
  });

  it.each([503, 422])("after a %i the rest of the reply goes to speechSynthesis without asking again", async (status) => {
    const h = harness();
    const done = playSentences(["One.", "Two.", "Three."], h.deps, new AbortController().signal, true);
    h.fetches.get("One.")!.reject(new ApiError("http", "down", status));
    await done;
    expect(h.log).toEqual(["fetch One.", "browser One.", "browser Two.", "browser Three."]);
  });

  it("falls back when a WAV can't be played (audio still locked)", async () => {
    const h = harness();
    h.deps.playAudio = async () => {
      throw new Error("audio is locked");
    };
    const done = playSentences(["One."], h.deps, new AbortController().signal, true);
    h.fetches.get("One.")!.resolve(wav("One."));
    await done;
    expect(h.log).toEqual(["fetch One.", "browser One."]);
  });

  it("uses only speechSynthesis on the browser route", async () => {
    const h = harness();
    await playSentences(["Bir.", "İki."], h.deps, new AbortController().signal, false);
    expect(h.log).toEqual(["browser Bir.", "browser İki."]);
  });

  it("stops between sentences when aborted (barge-in)", async () => {
    const h = harness();
    const ctrl = new AbortController();
    const done = playSentences(["One.", "Two.", "Three."], h.deps, ctrl.signal, true);
    h.fetches.get("One.")!.resolve(wav("One."));
    await flush();
    ctrl.abort();
    h.plays[0]!.resolve();
    h.fetches.get("Two.")!.resolve(wav("Two."));
    await done;
    expect(h.log).toEqual(["fetch One.", "fetch Two.", "play One."]);
  });
});
