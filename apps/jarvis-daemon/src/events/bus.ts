import type { JarvisEvent } from "@superskill/protocol";
import { EVENT_RING_CAPACITY } from "../constants.js";
import { pushBounded } from "../util/array.js";
import { nowIso, systemClock, type Clock } from "../util/clock.js";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** What producers publish: any non-heartbeat event without seq/at (the bus assigns them). */
export type EventInput = DistributiveOmit<Exclude<JarvisEvent, { type: "heartbeat" }>, "seq" | "at">;
export type Listener = (e: JarvisEvent) => void;

/** Narrow publishing interface for services (ISP). */
export interface EventPublisher {
  publish(input: EventInput, audience?: readonly string[]): void;
}

/**
 * Global ordered event stream with a ring buffer for Last-Event-ID replay.
 * seq is monotonic and starts above the highest seq persisted in task logs,
 * so ids never go backwards across restarts.
 */
export class EventBus implements EventPublisher {
  private buf: JarvisEvent[] = [];
  private seq: number;
  private listeners = new Set<Listener>();
  /** Who may see an event, when its publisher said (seq -> user ids). Pruned with the ring. */
  private audiences = new Map<number, readonly string[]>();

  constructor(
    startSeq = 0,
    readonly capacity = EVENT_RING_CAPACITY,
    private readonly clock: Clock = systemClock,
  ) {
    this.seq = startSeq;
  }

  get lastSeq(): number {
    return this.seq;
  }

  /** audience: the users whose devices get it; omitted, the stream decides (task owner, everyone). */
  publish(input: EventInput, audience?: readonly string[]): JarvisEvent {
    const e = { ...input, seq: ++this.seq, at: nowIso(this.clock) } as JarvisEvent;
    pushBounded(this.buf, e, this.capacity);
    if (audience) this.audiences.set(e.seq, audience);
    const oldest = this.buf[0]?.seq;
    if (oldest !== undefined && this.audiences.size > this.capacity) for (const k of this.audiences.keys()) if (k < oldest) this.audiences.delete(k);
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        // A broken subscriber must not break publishing.
      }
    }
    return e;
  }

  /** The audience the publisher gave this event, if any. */
  audienceOf(seq: number): readonly string[] | undefined {
    return this.audiences.get(seq);
  }

  /** Heartbeats reuse the current seq so Last-Event-ID stays valid; they are never buffered. */
  heartbeat(): JarvisEvent {
    return { type: "heartbeat", seq: this.seq, at: nowIso(this.clock) };
  }

  /** Buffered events with seq > lastId; `complete` is false if some were already evicted. */
  since(lastId: number): { events: JarvisEvent[]; complete: boolean } {
    const events = this.buf.filter((e) => e.seq > lastId);
    const oldest = this.buf[0]?.seq ?? this.seq + 1;
    return { events, complete: lastId >= oldest - 1 };
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }
}
