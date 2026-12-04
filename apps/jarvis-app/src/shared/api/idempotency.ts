export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // randomUUID needs a secure context; plain-http LAN testing still gets a unique key.
  return `k${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}
