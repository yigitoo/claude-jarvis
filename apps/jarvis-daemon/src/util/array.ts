/** Appends to a rolling buffer, then drops the oldest items so at most `max` remain. */
export function pushBounded<T>(buffer: T[], item: T, max: number): void {
  buffer.push(item);
  if (buffer.length > max) buffer.splice(0, buffer.length - max);
}
