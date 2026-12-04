import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { EventBus } from "../src/events/bus.js";
import { IdempotencyStore, InvalidIdempotencyKeyError } from "../src/tasks/idempotency.js";
import { decodeCursor, encodeCursor } from "../src/tasks/cursor.js";
import { FakeClock, tmpDir } from "./helpers.js";

const text = (n: number) => ({ type: "task.text" as const, taskId: "t1", text: `m${n}` });

describe("event bus ring buffer", () => {
  it("assigns monotonic seq starting after startSeq", () => {
    const bus = new EventBus(41);
    expect(bus.publish(text(1)).seq).toBe(42);
    expect(bus.publish(text(2)).seq).toBe(43);
    expect(bus.lastSeq).toBe(43);
  });

  it("replays events after Last-Event-ID", () => {
    const bus = new EventBus();
    for (let i = 1; i <= 5; i++) bus.publish(text(i));
    const { events, complete } = bus.since(3);
    expect(events.map((e) => e.seq)).toEqual([4, 5]);
    expect(complete).toBe(true);
  });

  it("keeps only the last N events and reports gaps", () => {
    const bus = new EventBus(0, 3);
    for (let i = 1; i <= 10; i++) bus.publish(text(i));
    expect(bus.since(0).events.map((e) => e.seq)).toEqual([8, 9, 10]);
    expect(bus.since(0).complete).toBe(false);
    expect(bus.since(7).complete).toBe(true);
  });

  it("heartbeats reuse the current seq and are not buffered", () => {
    const bus = new EventBus();
    bus.publish(text(1));
    expect(bus.heartbeat()).toMatchObject({ type: "heartbeat", seq: 1 });
    expect(bus.since(0).events).toHaveLength(1);
  });

  it("isolates broken subscribers", () => {
    const bus = new EventBus();
    const seen: number[] = [];
    bus.subscribe(() => {
      throw new Error("boom");
    });
    bus.subscribe((e) => seen.push(e.seq));
    bus.publish(text(1));
    expect(seen).toEqual([1]);
  });
});

describe("idempotency keys", () => {
  it("returns the same task for the same key + body within 24h, per device scope", () => {
    const { dir, cleanup } = tmpDir();
    const clock = new FakeClock();
    const store = new IdempotencyStore(join(dir, "idem.json"), clock);
    const body = { prompt: "hi" };
    expect(store.lookup("d1", "k1", body)).toEqual({ kind: "miss" });
    store.remember("d1", "k1", body, "t_1");
    expect(store.lookup("d1", "k1", body)).toEqual({ kind: "hit", taskId: "t_1" });
    expect(store.lookup("d2", "k1", body)).toEqual({ kind: "miss" });
    expect(store.lookup("d1", "k1", { prompt: "other" })).toEqual({ kind: "conflict" });
    expect(new IdempotencyStore(join(dir, "idem.json"), clock).lookup("d1", "k1", body).kind).toBe("hit");
    clock.advance(24 * 3600 * 1000 + 1);
    expect(store.lookup("d1", "k1", body)).toEqual({ kind: "miss" });
    cleanup();
  });

  it("validates key format", () => {
    expect(() => IdempotencyStore.validate("550e8400-e29b-41d4-a716-446655440000")).not.toThrow();
    expect(() => IdempotencyStore.validate("bad key!")).toThrow(InvalidIdempotencyKeyError);
    expect(() => IdempotencyStore.validate("")).toThrow(InvalidIdempotencyKeyError);
  });
});

describe("task cursors", () => {
  it("round-trip and reject garbage", () => {
    const c = encodeCursor({ createdAt: "2026-12-04T10:00:00.000Z", id: "t_1" });
    expect(decodeCursor(c)).toEqual({ createdAt: "2026-12-04T10:00:00.000Z", id: "t_1" });
    expect(decodeCursor("garbage")).toBeNull();
  });
});
