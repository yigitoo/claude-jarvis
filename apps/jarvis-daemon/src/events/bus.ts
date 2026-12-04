import type { JarvisEvent } from "@superskill/protocol";
import { nowIso } from "./util.js";

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
export type EventInput = DistributiveOmit<Exclude<JarvisEvent, { type: "heartbeat" }>, "seq" | "at">;
export type Listener = (e: JarvisEvent) => void;

/**
 * Global ordered event stream with a ring buffer for Last-Event-ID replay.
 * seq is monotonic for the lifetime of the process and starts above the
 * highest seq persisted in task logs, so ids never go backwards across restarts.
 */
export class EventBus {
  private buf: JarvisEvent[] = [];
  private seq: number;
  private listeners = new Set<Listener>();

  constructor(
    readonly capacity = 2000,
    startSeq = 0,
  ) {
    this.seq = startSeq;
  }

  get lastSeq(): number {
    return this.seq;
  }

  publish(input: EventInput): JarvisEvent {
    const e = { ...input, seq: ++this.seq, at: nowIso() } as JarvisEvent;
    this.buf.push(e);
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity);
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        /* a broken subscriber must not break publishing */
      }
    }
    return e;
  }

  heartbeat(): JarvisEvent {
    return { type: "heartbeat", seq: this.seq, at: nowIso() };
  }

  /**
   * Events with seq > lastId still in the buffer. `complete` is false when
   * the client is so far behind that some events were already evicted
   * (it should refetch state via REST).
   */
  since(lastId: number): { events: JarvisEvent[]; complete: boolean } {
    const events = this.buf.filter((e) => e.seq > lastId);
    const oldest = this.buf[0]?.seq ?? this.seq + 1;
    return { events, complete: lastId >= oldest - 1 || lastId >= this.seq };
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }
}
