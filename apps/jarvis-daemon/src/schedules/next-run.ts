import type { Schedule } from "@superskill/protocol";

type When = Pick<Schedule, "repeat" | "time" | "weekday">;

/** The first local time strictly after `after` that matches the schedule. */
export function nextRun(s: When, after: number): number {
  const [hh = 0, mm = 0] = s.time.split(":").map(Number);
  const start = new Date(after);
  if (s.repeat === "hourly") {
    const d = new Date(start);
    d.setMinutes(mm, 0, 0);
    if (d.getTime() <= after) d.setHours(d.getHours() + 1);
    return d.getTime();
  }
  for (let i = 0; i <= 8; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, hh, mm, 0, 0);
    if (d.getTime() <= after) continue;
    const day = d.getDay();
    if (s.repeat === "weekdays" && (day === 0 || day === 6)) continue;
    if (s.repeat === "weekly" && day !== s.weekday) continue;
    return d.getTime();
  }
  throw new Error("unreachable: no run within 8 days");
}
