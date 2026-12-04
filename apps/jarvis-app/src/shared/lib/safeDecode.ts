/** decodeURIComponent that tolerates already-decoded or malformed input. */
export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
