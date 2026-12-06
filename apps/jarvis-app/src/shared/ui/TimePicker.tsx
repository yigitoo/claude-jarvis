import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Clock } from "lucide-react";
import { cx } from "../lib/cx";

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const STEP_MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const PRESETS = ["08:00", "09:00", "12:00", "18:00", "22:00"];

function parse(value: string): [number, number] {
  const m = /^(\d\d):(\d\d)$/.exec(value);
  return m ? [Number(m[1]), Number(m[2])] : [9, 0];
}

const ROW = 40;
const VISIBLE_ROWS = 5;

/**
 * An alarm-clock wheel: the list scrolls and snaps, the row under the centre band is the value.
 * Rows tilt away and fade with their distance from the centre, like the iOS picker.
 */
function Wheel({ label, items, value, onPick, open }: { label: string; items: number[]; value: number; onPick: (n: number) => void; open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const index = Math.max(0, items.indexOf(value));

  const paint = () => {
    const el = ref.current;
    if (!el) return;
    const centre = el.scrollTop / ROW;
    el.querySelectorAll<HTMLElement>("[data-row]").forEach((row, i) => {
      const d = Math.max(-2.6, Math.min(2.6, i - centre));
      row.style.transform = `rotateX(${-d * 18}deg) scale(${1 - Math.abs(d) * 0.06})`;
      row.style.opacity = String(Math.max(0.18, 1 - Math.abs(d) * 0.32));
    });
  };

  // Put the current value under the band when the picker opens or the value changes elsewhere.
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (Math.round(el.scrollTop / ROW) !== index) el.scrollTo({ top: index * ROW });
    paint();
  }, [open, index]);

  const onScroll = () => {
    paint();
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
      const n = items[i];
      if (n !== undefined && n !== value) onPick(n);
    }, 90);
  };

  const step = (delta: number) => {
    const i = Math.max(0, Math.min(items.length - 1, index + delta));
    ref.current?.scrollTo({ top: i * ROW, behavior: "smooth" });
    const n = items[i];
    if (n !== undefined) onPick(n);
  };

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuetext={pad(value)}
      aria-valuemin={items[0]}
      aria-valuemax={items[items.length - 1]}
      onScroll={onScroll}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") (e.preventDefault(), step(-1));
        else if (e.key === "ArrowDown") (e.preventDefault(), step(1));
      }}
      style={{ height: ROW * VISIBLE_ROWS, paddingBlock: ROW * 2, perspective: "600px" }}
      className="jv-wheel relative z-10 w-16 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-md outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-scrollbar]:hidden"
    >
      {items.map((n) => (
        <button
          key={n}
          type="button"
          tabIndex={-1}
          data-row=""
          onClick={() => step(items.indexOf(n) - index)}
          style={{ height: ROW }}
          className={cx("flex w-full snap-center items-center justify-center font-mono text-[22px] tabular-nums will-change-transform", n === value ? "font-semibold text-fg" : "text-muted")}
        >
          {pad(n)}
        </button>
      ))}
    </div>
  );
}

/**
 * A 24-hour time field that opens in place (it lives inside modal sheets, where a floating
 * popover would land behind the dialog). Hours and minutes turn on alarm-clock wheels, with a
 * row of common times; `minutesOnly` keeps just the minutes (for "every hour at :15").
 */
export function TimePicker({ value, onChange, minutesOnly, label }: { value: string; onChange: (v: string) => void; minutesOnly?: boolean; label: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const [h, m] = parse(value);
  const minutes = STEP_MINUTES.includes(m) ? STEP_MINUTES : [...STEP_MINUTES, m].sort((a, b) => a - b);
  const set = (hh: number, mm: number) => onChange(`${pad(hh)}:${pad(mm)}`);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-label={`${label}: ${minutesOnly ? `:${pad(m)}` : value}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "pressable flex w-full items-center gap-2.5 rounded-md bg-surface-2 px-3 py-2.5 text-left ring-1 ring-transparent outline-none focus-visible:ring-focus pointer-fine:py-2",
          open && "ring-line-strong",
        )}
      >
        <Clock className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex-1 font-mono text-sm text-fg tabular-nums">
          {minutesOnly ? (
            <>
              <span className="text-subtle">every hour at </span>:{pad(m)}
            </>
          ) : (
            <>
              {pad(h)}
              <span className="text-subtle">:</span>
              {pad(m)}
            </>
          )}
        </span>
        <ChevronDown className={cx("size-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={panelId} className={cx("jv-reveal grid", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!open}>
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-3 rounded-lg p-1 pt-0">
            {minutesOnly ? null : (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common times">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onChange(p)}
                    className={cx(
                      "pressable rounded-full px-2.5 py-1 font-mono text-xs tabular-nums ring-1 transition-colors",
                      p === value ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg hover:ring-line-strong",
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
            <div className="relative mx-auto flex items-center justify-center gap-1 px-2">
              {/* The centre band: what sits inside it is the chosen time. */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-10 -translate-y-1/2 rounded-lg bg-surface-2" />
              {minutesOnly ? <span className="relative z-10 font-mono text-[22px] text-subtle">:</span> : null}
              {minutesOnly ? null : <Wheel label="Hour" items={HOURS} value={h} onPick={(n) => set(n, m)} open={open} />}
              {minutesOnly ? null : <span className="relative z-10 font-mono text-[22px] font-semibold text-subtle">:</span>}
              <Wheel label="Minute" items={minutes} value={m} onPick={(n) => set(h, n)} open={open} />
            </div>
            <button type="button" onClick={() => setOpen(false)} className="pressable self-end rounded-md px-3 py-1.5 text-sm font-medium text-fg hover:bg-surface-2">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
