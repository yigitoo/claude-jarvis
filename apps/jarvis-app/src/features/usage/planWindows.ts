import type { PlanUsage } from "@superskill/protocol";

export interface PlanWindowRow {
  id: string;
  label: string;
  /** For the narrow sidebar. */
  short: string;
  /** Percent used, 0-100, rounded. */
  percent: number;
  resetsAt: string | null;
}

/** "Max", "Pro", or null when the plan didn't say. */
export function planName(plan: PlanUsage): string | null {
  const s = plan.subscription?.trim();
  return s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : null;
}

/** The plan's limit windows that were reported, the current session first, as Claude lists them. */
export function planWindows(plan: PlanUsage): PlanWindowRow[] {
  const rows: PlanWindowRow[] = [];
  const pct = (p: number) => Math.min(100, Math.max(0, Math.round(p)));
  if (plan.fiveHour) rows.push({ id: "fiveHour", label: "Current session", short: "Session", percent: pct(plan.fiveHour.percent), resetsAt: plan.fiveHour.resetsAt });
  if (plan.sevenDay) rows.push({ id: "sevenDay", label: "Weekly · all models", short: "Weekly", percent: pct(plan.sevenDay.percent), resetsAt: plan.sevenDay.resetsAt });
  for (const m of plan.models ?? []) rows.push({ id: `model:${m.name}`, label: `Weekly · ${m.name}`, short: m.name, percent: pct(m.percent), resetsAt: m.resetsAt });
  return rows;
}

/**
 * When a window resets: the time today ("Resets 14:30"), the weekday and time within a week
 * ("Resets Fri 02:00"), else the date. Null when unknown or already past.
 */
export function resetLabel(resetsAt: string | null, now: number, locale?: string): string | null {
  if (!resetsAt) return null;
  const at = Date.parse(resetsAt);
  if (!(at > now)) return null;
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const sameDay = new Date(now).toDateString() === d.toDateString();
  if (sameDay) return `Resets ${time}`;
  if (at - now < 7 * 86_400_000) return `Resets ${d.toLocaleDateString(locale, { weekday: "short" })} ${time}`;
  return `Resets ${d.toLocaleDateString(locale, { month: "short", day: "numeric" })}`;
}

/** Bar tone: calm, then a warning near the limit, then danger at it. */
export function meterTone(percent: number): "ok" | "warn" | "full" {
  return percent >= 100 ? "full" : percent >= 80 ? "warn" : "ok";
}

/** "%15 of the monthly limit", "On", or null when extra usage is off or unknown. */
export function extraUsageText(plan: PlanUsage): string | null {
  const x = plan.extraUsage;
  if (!x?.enabled) return null;
  return x.percent !== null ? `%${Math.round(x.percent)} of the monthly limit` : "On";
}
