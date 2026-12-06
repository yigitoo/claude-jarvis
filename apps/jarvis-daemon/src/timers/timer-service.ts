import { execFile } from "node:child_process";
import type { EventPublisher } from "../events/bus.js";
import { newId } from "../util/id.js";

/** The longest timer or reminder Jarvis keeps (in memory: a restart drops them). */
export const TIMER_MAX_MS = 24 * 60 * 60_000;
const MAX_TIMERS = 50;

export interface Timer {
  id: string;
  label: string;
  dueAt: string;
  taskId: string | null;
}

export interface TimerServiceDeps {
  bus: EventPublisher;
  now?: () => number;
  /** Rings on this computer when it fires (a notification with a sound); swapped out in tests. */
  ring?: (label: string) => void;
}

/** macOS notification with a sound; elsewhere nothing (the app speaks and shows it). */
export function macRing(label: string): void {
  if (process.platform !== "darwin") return;
  const text = label.replace(/["\\]/g, "");
  execFile("osascript", ["-e", `display notification "${text}" with title "Jarvis" sound name "Glass"`], () => undefined);
}

/**
 * Timers and reminders that never block a reply: `set` returns at once and the daemon fires the
 * timer later on its own (a `timer.fired` event the apps speak and show, plus a ring here).
 * An agent that ran `sleep 60 &` instead kept its whole turn open until the sleep ended.
 */
export class TimerService {
  private readonly timers = new Map<string, { timer: Timer; handle: NodeJS.Timeout }>();
  private readonly now: () => number;
  private readonly ring: (label: string) => void;

  constructor(private readonly deps: TimerServiceDeps) {
    this.now = deps.now ?? Date.now;
    this.ring = deps.ring ?? macRing;
  }

  set(input: { seconds: number; label: string; taskId?: string | null }): Timer {
    const ms = Math.round(input.seconds * 1000);
    if (!Number.isFinite(ms) || ms < 1000 || ms > TIMER_MAX_MS) throw new Error("A timer is from 1 second to 24 hours.");
    if (this.timers.size >= MAX_TIMERS) throw new Error(`At most ${MAX_TIMERS} timers at once.`);
    const timer: Timer = { id: newId("tm"), label: input.label.trim().slice(0, 200) || "Timer", dueAt: new Date(this.now() + ms).toISOString(), taskId: input.taskId ?? null };
    const handle = setTimeout(() => this.fire(timer.id), ms);
    handle.unref?.();
    this.timers.set(timer.id, { timer, handle });
    return timer;
  }

  list(): Timer[] {
    return [...this.timers.values()].map((t) => t.timer).sort((a, b) => (a.dueAt < b.dueAt ? -1 : 1));
  }

  cancel(id: string): boolean {
    const t = this.timers.get(id);
    if (!t) return false;
    clearTimeout(t.handle);
    this.timers.delete(id);
    return true;
  }

  stop(): void {
    for (const t of this.timers.values()) clearTimeout(t.handle);
    this.timers.clear();
  }

  private fire(id: string): void {
    const t = this.timers.get(id);
    if (!t) return;
    this.timers.delete(id);
    this.deps.bus.publish({ type: "timer.fired", timerId: t.timer.id, label: t.timer.label, taskId: t.timer.taskId });
    try {
      this.ring(t.timer.label);
    } catch {
      // The event already went out; a missing notifier must not throw from a timer.
    }
  }
}
