import { Pause, Play, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useNow } from "../../../shared/hooks/useNow";
import { countdown, shortAgo } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { bridgeCall, isDesktopShell } from "../../../shared/lib/desktopShell";
import { toast } from "../../../shared/toast/toast";
import { useSchedules } from "../../schedules/hooks/useSchedules";
import { useAllRecentTasks } from "../../tasks/hooks/useTasks";
import { chatHeads } from "../../tasks/threads";
import { StatusGlyph } from "../../tasks/components/StatusGlyph";
import { statusLabel } from "../../tasks/labels";
import { MainLink } from "../../desktop/components/MainLink";
import { bytes, uptime } from "../hudState";
import { useSystemStats } from "../hooks/useSystemStats";
import { useWeather } from "../hooks/useWeather";
import { usePlanUsage } from "../hooks/usePlanUsage";
import { addTime, hudTimer, IDLE, leftMs, remainingShare, togglePause } from "../timer";
import { Bracketed, Dial, HudLabel } from "./HudInstruments";

const locale = () => (typeof navigator === "undefined" ? undefined : navigator.language);

/** A readout row: spaced-caps label on the left, a mono value (and its unit) on the right, a hairline under it. */
function Row({ label, value, unit, share, warn, title }: { label: string; value: string; unit?: string; share?: number | null; warn?: boolean; title?: string }) {
  return (
    <div className="border-b border-fg/6 py-3" title={title}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="micro-label text-subtle">{label}</span>
        <span className={cx("min-w-0 truncate font-mono text-xl font-normal tracking-tight tabular-nums", warn ? "text-danger-text" : "text-fg")}>
          {value}
          {unit ? <small className="ml-0.5 text-xs text-subtle">{unit}</small> : null}
        </span>
      </div>
      {share !== undefined ? (
        <div aria-hidden="true" className="mt-2 h-0.5 bg-fg/6">
          <div className="h-full bg-signal transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.round(Math.min(1, Math.max(0, share ?? 0)) * 100)}%` }} />
        </div>
      ) : null}
    </div>
  );
}

const left = (w: { percent: number } | undefined) => (w ? `${Math.max(0, Math.round(100 - w.percent))}` : "—");
const resets = (w: { resetsAt: string | null } | undefined, now: number) => {
  if (!w?.resetsAt) return undefined;
  const ms = Date.parse(w.resetsAt) - now;
  if (!(ms > 0)) return undefined;
  const h = Math.floor(ms / 3_600_000);
  // Compact like the app's other times ("3d", "2h", "5m"): it sits in a dense panel.
  return `Resets in ${h >= 24 ? `${Math.round(h / 24)}d` : h >= 1 ? `${h}h` : `${Math.max(1, Math.round(ms / 60_000))}m`}`;
};

/**
 * The left column, read at a glance: the time, big and mono, the date, then one hairline row
 * each for this computer's load (GET /v1/system/stats), Istanbul's weather and what is left of
 * the plan's limits (from the latest run that reported them).
 */
export function ReadoutPanel() {
  const now = useNow(1000);
  const d = new Date(now);
  // "07:00" big, an "AM" (where the locale has one) small beside it, so it never wraps.
  const parts = new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit" }).formatToParts(d);
  const hm = parts.filter((x) => x.type !== "dayPeriod").map((x) => x.value).join("").trim();
  const period = parts.find((x) => x.type === "dayPeriod")?.value;
  const date = d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
  const stats = useSystemStats();
  const s = stats.data;
  const weather = useWeather();
  const w = weather.data;
  const usage = usePlanUsage();
  const five = usage?.plan.fiveHour;
  const week = usage?.plan.sevenDay;
  return (
    <section aria-label="Time, system and usage" className="flex flex-col">
      <p className="font-mono text-6xl leading-none font-light tracking-[-0.04em] whitespace-nowrap tabular-nums">
        {hm}
        {period ? <small className="ml-2 align-top text-sm tracking-normal text-subtle">{period}</small> : null}
      </p>
      <p className="micro-label mt-2.5 text-subtle">{date.replace(/,/g, " ·")}</p>
      <div className="mt-7">
        {stats.isError && !s ? (
          <p className="border-b border-fg/6 py-3 text-xs text-muted">This computer's Jarvis can't report its load yet.</p>
        ) : (
          <>
            <Row label="CPU" value={s ? String(Math.round(s.cpu.percent)) : "…"} unit="%" share={s ? s.cpu.percent / 100 : null} title={s ? `${s.cpu.cores} cores, up ${uptime(s.uptimeSec)}` : undefined} />
            <Row label="Memory" value={s ? bytes(s.memory.usedBytes).replace(/\s?[A-Z]B$/, "") : "…"} unit={s ? `/${bytes(s.memory.totalBytes)}` : undefined} share={s ? s.memory.percent / 100 : null} />
            <Row label="Disk" value={s?.disk ? String(Math.round(s.disk.percent)) : s ? "—" : "…"} unit="%" share={s?.disk ? s.disk.percent / 100 : null} title={s?.disk ? `${bytes(s.disk.totalBytes - s.disk.usedBytes)} free` : undefined} />
            {s?.battery ? <Row label="Battery" value={String(Math.round(s.battery.percent))} unit={s.battery.charging ? "% ↑" : "%"} warn={s.battery.percent <= 15 && !s.battery.charging} /> : null}
          </>
        )}
        <Row
          label={w ? w.place : "Weather"}
          value={w ? `${Math.round(w.temperatureC)}°` : weather.isError ? "—" : "…"}
          unit={w ? ` ${w.summary}` : undefined}
          title={weather.isError ? "Weather is unavailable (offline, or the daemon needs an update)" : undefined}
        />
        {usage ? (
          <>
            <Row label="5-hour left" value={left(five)} unit={five ? "%" : undefined} share={five ? 1 - five.percent / 100 : undefined} warn={!!five && five.percent >= 90} title={resets(five, now)} />
            <Row label="Weekly left" value={left(week)} unit={week ? "%" : undefined} share={week ? 1 - week.percent / 100 : undefined} warn={!!week && week.percent >= 90} title={resets(week, now)} />
          </>
        ) : (
          <Row label="Usage" value="—" title="No recent run reported plan limits (an API key, or nothing run yet)" />
        )}
      </div>
    </section>
  );
}

/**
 * The phone's version of the left column: one quiet mono line under the status strip, so the
 * weather, load and what is left of the plan are there without the side panels.
 */
export function CompactReadout({ className }: { className?: string }) {
  const stats = useSystemStats();
  const s = stats.data;
  const w = useWeather().data;
  const usage = usePlanUsage();
  const five = usage?.plan.fiveHour;
  const week = usage?.plan.sevenDay;
  const items: { label: string; value: string; warn?: boolean }[] = [];
  if (w) items.push({ label: w.place, value: `${Math.round(w.temperatureC)}° ${w.summary}` });
  if (s) items.push({ label: "CPU", value: `${Math.round(s.cpu.percent)}%` });
  if (s?.battery) items.push({ label: "Bat", value: `${Math.round(s.battery.percent)}%${s.battery.charging ? "↑" : ""}`, warn: s.battery.percent <= 15 && !s.battery.charging });
  if (five) items.push({ label: "5h", value: `${left(five)}% left`, warn: five.percent >= 90 });
  else if (week) items.push({ label: "Week", value: `${left(week)}% left`, warn: week.percent >= 90 });
  if (!items.length) return null;
  return (
    <p aria-label="Weather, system and usage" className={cx("flex items-center justify-center gap-x-3 overflow-x-auto px-4 font-mono text-[11px] whitespace-nowrap text-subtle [scrollbar-width:none]", className)}>
      {items.map((it, i) => (
        <span key={it.label} className="inline-flex items-baseline gap-1.5">
          {i > 0 ? <span aria-hidden="true" className="text-fg/15">·</span> : null}
          <span className="uppercase tracking-[0.14em]">{it.label}</span>
          <span className={cx("tabular-nums", it.warn ? "text-danger-text" : "text-fg/80")}>{it.value}</span>
        </span>
      ))}
    </p>
  );
}

const ADD = [
  { label: "+1 min", ms: 60_000 },
  { label: "+5 min", ms: 5 * 60_000 },
  { label: "+15 min", ms: 15 * 60_000 },
];

/** A countdown kept on this device (survives closing the HUD); says so when it runs out. */
export function TimerPanel() {
  const t = hudTimer.use();
  const now = useNow(t.state === "running" ? 250 : 60_000);
  const left = leftMs(t, now);
  const fired = useRef(false);

  useEffect(() => {
    if (t.state !== "running") {
      fired.current = false;
      return;
    }
    if (left > 0 || fired.current) return;
    fired.current = true;
    hudTimer.set(IDLE);
    toast("Timer done");
    if (isDesktopShell()) bridgeCall((b) => b.notify({ title: "Timer done", body: "Your Jarvis timer ran out." }));
  }, [t.state, left]);

  const btn = "pressable inline-flex h-7 items-center gap-1 rounded-md border border-fg/15 px-2 font-mono text-[11px] text-muted hover:border-signal/60 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal";
  return (
    <Bracketed className="flex flex-col gap-2.5">
      <HudLabel value={t.state === "paused" ? "paused" : undefined}>Timer</HudLabel>
      <div className="flex items-center gap-4">
        <Dial share={remainingShare(t, now)} label={t.state === "idle" ? "Timer, not set" : `Timer, ${countdown(left)} left`} size={88}>
          <span className="font-display text-xl font-medium tabular-nums">{t.state === "idle" ? "0:00" : countdown(left)}</span>
        </Dial>
        <div className="flex flex-1 flex-wrap gap-1.5">
          {ADD.map((a) => (
            <button key={a.label} type="button" className={btn} onClick={() => hudTimer.set((x) => addTime(x, a.ms, Date.now()))}>
              <Plus className="size-3" aria-hidden="true" />
              {a.label.slice(1)}
            </button>
          ))}
          {t.state !== "idle" ? (
            <>
              <button type="button" className={btn} onClick={() => hudTimer.set((x) => togglePause(x, Date.now()))}>
                {t.state === "running" ? <Pause className="size-3" aria-hidden="true" /> : <Play className="size-3" aria-hidden="true" />}
                {t.state === "running" ? "Pause" : "Resume"}
              </button>
              <button type="button" className={btn} onClick={() => hudTimer.set(IDLE)}>
                <X className="size-3" aria-hidden="true" />
                Cancel
              </button>
            </>
          ) : null}
        </div>
      </div>
    </Bracketed>
  );
}

function when(iso: string, now: number): string {
  const d = new Date(iso);
  const today = new Date(now);
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return time;
  return `${d.toLocaleDateString(locale(), { weekday: "short" })} ${time}`;
}

/** The next scheduled runs (Scheduled), soonest first. */
export function AgendaPanel() {
  const schedules = useSchedules();
  const now = useNow(60_000);
  const next = (schedules.data ?? [])
    .filter((s) => s.enabled && s.nextRunAt)
    .sort((a, b) => Date.parse(a.nextRunAt!) - Date.parse(b.nextRunAt!))
    .slice(0, 4);
  return (
    <Bracketed className="flex flex-col gap-2.5">
      <HudLabel value={schedules.data ? String(next.length) : undefined}>Up next</HudLabel>
      {next.length === 0 ? (
        <p className="text-xs text-muted">{schedules.isPending ? "…" : schedules.isError ? "Couldn't load." : "Nothing scheduled."}</p>
      ) : (
        <ul className="flex flex-col">
          {next.map((s) => (
            <li key={s.id} className="flex items-baseline justify-between gap-3 border-b border-fg/6 py-2.5 text-sm text-fg/85">
              <span className="truncate">{s.title}</span>
              <span className="shrink-0 font-mono text-xs text-subtle tabular-nums">{when(s.nextRunAt!, now)}</span>
            </li>
          ))}
        </ul>
      )}
    </Bracketed>
  );
}

/** The latest conversations across projects, with their state. */
export function RecentPanel() {
  const recent = useAllRecentTasks();
  const now = useNow(30_000);
  const items = chatHeads((recent.data?.items ?? []).filter((t) => !t.archivedAt)).slice(0, 5);
  return (
    <Bracketed className="flex flex-col gap-2.5">
      <HudLabel>Recent</HudLabel>
      {items.length === 0 ? (
        <p className="text-xs text-muted">{recent.isPending ? "…" : recent.isError ? "Couldn't load." : "Nothing yet."}</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((t) => (
            <li key={t.id}>
              <MainLink route={`/t/${t.id}`} className="flex items-center gap-2.5 border-b border-fg/6 py-2.5 text-sm text-fg/85 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal">
                <StatusGlyph status={t.status} className="size-3.5 shrink-0" />
                <span className="sr-only">{statusLabel[t.status]}</span>
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="shrink-0 font-mono text-[11px] text-subtle tabular-nums">{shortAgo(t.updatedAt, now)}</span>
              </MainLink>
            </li>
          ))}
        </ul>
      )}
    </Bracketed>
  );
}
