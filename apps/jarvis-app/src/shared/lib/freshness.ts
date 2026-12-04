/** Events older than this are history (e.g. replayed after a reconnect): don't react with side effects. */
export const FRESH_EVENT_MS = 30_000;

export const isFresh = (at: string, now = Date.now()): boolean => now - Date.parse(at) <= FRESH_EVENT_MS;
