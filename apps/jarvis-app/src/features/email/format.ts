import type { OutboxItem } from "@superskill/protocol";

/** Mail-list time, as Gmail shows it: the clock time today, "Dec 5" this year, a short date before that. */
export function mailTime(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.getFullYear() === today.getFullYear()) return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleDateString(undefined, { year: "2-digit", month: "numeric", day: "numeric" });
}

/** The time a row is sorted and labelled by: when it went out, or when it will. */
export const mailAt = (m: OutboxItem): string => m.sentAt ?? m.sendAt;

/** One line of the body for the list: whitespace folded, quoted reply lines dropped. */
export function snippet(body: string, max = 140): string {
  const text = body
    .split("\n")
    .filter((l) => !l.trimStart().startsWith(">"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

/** Recipients as a row title: the local part of each address, so long lists still fit. */
export function recipients(m: Pick<OutboxItem, "to" | "cc">): string {
  const all = [...m.to, ...m.cc];
  if (!all.length) return "(no recipient)";
  const names = all.map((a) => a.split("@")[0] || a);
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} +${names.length - 3}` : names.join(", ");
}

/** The letter in a row's avatar. */
export const initial = (s: string): string => (s.trim()[0] ?? "?").toUpperCase();

/** Does a row match the list's search box? Case-insensitive across the fields you would look for. */
export function matches(q: string, ...fields: (string | null | undefined)[]): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((f) => f?.toLowerCase().includes(needle));
}
