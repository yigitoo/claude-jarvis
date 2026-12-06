import type { Schedule, ScheduleRepeat } from "@superskill/protocol";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export const repeatLabel: Record<ScheduleRepeat, string> = { hourly: "Every hour", daily: "Every day", weekdays: "Weekdays", weekly: "Every week" };

/** "Every day at 09:00", "Mondays at 18:30", "Every hour at :15". */
export function whenText(s: Pick<Schedule, "repeat" | "time" | "weekday">): string {
  if (s.repeat === "hourly") return `Every hour at :${s.time.slice(3)}`;
  if (s.repeat === "weekly") return `${WEEKDAYS[s.weekday]}s at ${s.time}`;
  return `${repeatLabel[s.repeat]} at ${s.time}`;
}

/** "Next: today 09:00", "Next: Mon 09:00". */
export function nextText(iso: string | null, now: number): string {
  if (!iso) return "Paused";
  const d = new Date(iso);
  const today = new Date(now);
  const tomorrow = new Date(now + 86_400_000);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const day = same(d, today) ? "today" : same(d, tomorrow) ? "tomorrow" : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  return `Next ${day} ${time}`;
}
