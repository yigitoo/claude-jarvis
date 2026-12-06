/** Fires when the hub can be reached again (the event stream is back live). */
const listeners = new Set<() => void>();

export function onReconnected(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyReconnected(): void {
  for (const fn of [...listeners]) fn();
}
