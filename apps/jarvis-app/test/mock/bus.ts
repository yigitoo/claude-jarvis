import { JarvisEventSchema, type JarvisEvent } from "@superskill/protocol";
import { iso } from "./clock.ts";

type Listener = (e: JarvisEvent) => void;
type Draft = JarvisEvent extends infer E ? (E extends JarvisEvent ? Omit<E, "seq" | "at"> : never) : never;

const RING_SIZE = 500;

/** Event log with a ring buffer for Last-Event-ID replay, like the daemon's. */
export class EventBus {
  private seq = 0;
  private ring: JarvisEvent[] = [];
  private listeners = new Set<Listener>();

  emit(draft: Draft): JarvisEvent {
    const event = JarvisEventSchema.parse({ ...draft, seq: ++this.seq, at: iso() });
    this.ring.push(event);
    if (this.ring.length > RING_SIZE) this.ring.shift();
    this.listeners.forEach((l) => l(event));
    return event;
  }

  /** Record without broadcasting (seed history). */
  record(draft: Draft, at: string): JarvisEvent {
    const event = JarvisEventSchema.parse({ ...draft, seq: ++this.seq, at });
    this.ring.push(event);
    return event;
  }

  since(lastId: number): JarvisEvent[] {
    return this.ring.filter((e) => e.seq > lastId);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}
