import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cx } from "../lib/cx";
import { dismissToast, toastStore, type Toast } from "./toast";

const GAP = 8;
/** How many show as a stack; older ones fade out behind. */
const VISIBLE = 3;
const PEEK = 10;
const SWIPE_DISMISS_PX = 48;

const toneIcon = {
  success: <CircleCheck className="size-[18px] shrink-0 text-success-text" strokeWidth={2} aria-hidden="true" />,
  danger: <CircleAlert className="size-[18px] shrink-0 text-danger-text" strokeWidth={2} aria-hidden="true" />,
  info: <Info className="size-[18px] shrink-0 text-muted" strokeWidth={2} aria-hidden="true" />,
  neutral: null,
};

function ToastCard({ t, index, offset, expanded, paused, onHeight }: { t: Toast; index: number; offset: number; expanded: boolean; paused: boolean; onHeight: (id: number, h: number) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const left = useRef(t.duration);

  useLayoutEffect(() => {
    if (ref.current) onHeight(t.id, ref.current.offsetHeight);
  });

  // The timer runs only while nothing is hovered and the page is visible.
  useEffect(() => {
    if (paused || t.leaving) return;
    const began = Date.now();
    const timer = setTimeout(() => dismissToast(t.id), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - began;
    };
  }, [paused, t.id, t.leaving]);

  const front = index === 0;
  const hidden = index >= VISIBLE;
  const y = expanded ? -offset : -index * PEEK;
  const scale = expanded ? 1 : 1 - index * 0.05;
  const style: CSSProperties = {
    transform: `translateY(${y + Math.max(0, drag)}px) scale(${scale})`,
    opacity: t.leaving || hidden ? 0 : drag > 0 ? 1 - drag / 160 : 1,
    zIndex: 100 - index,
    transition: start.current !== null ? "none" : undefined,
  };

  return (
    <li
      ref={ref}
      data-leaving={t.leaving ? "" : undefined}
      data-front={front ? "" : undefined}
      aria-hidden={hidden || undefined}
      style={style}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        start.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => start.current !== null && setDrag(e.clientY - start.current)}
      onPointerUp={() => {
        if (drag > SWIPE_DISMISS_PX) dismissToast(t.id);
        start.current = null;
        setDrag(0);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDrag(0);
      }}
      className={cx(
        "jv-toast pointer-events-auto absolute bottom-0 left-0 w-full origin-bottom touch-none select-none",
        hidden && "pointer-events-none",
      )}
    >
      <div
        className={cx(
          "flex items-start gap-3 rounded-xl bg-surface px-4 py-3 text-sm shadow-float ring-1 ring-line-strong/50",
          // Behind the front card only the edge shows; hide its content so the stack reads clean.
          !expanded && !front && "[&>*]:opacity-0",
        )}
      >
        {toneIcon[t.tone] ? <span className="mt-px">{toneIcon[t.tone]}</span> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 transition-opacity">
          <span className="font-medium text-fg">{t.message}</span>
          {t.description ? <span className="text-[13px] text-muted">{t.description}</span> : null}
        </div>
        {t.action ? (
          <button
            type="button"
            onClick={() => {
              t.action!.onClick();
              dismissToast(t.id);
            }}
            className="pressable -my-0.5 shrink-0 self-center rounded-md bg-fg px-2.5 py-1 text-xs font-semibold text-bg transition-opacity"
          >
            {t.action.label}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => dismissToast(t.id)}
          aria-label="Dismiss"
          className="-mt-0.5 -mr-1.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-subtle transition-opacity hover:bg-surface-2 hover:text-fg"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

/**
 * Sonner-style stack at the bottom centre: the newest toast in front, older ones tucked behind
 * it. Hover (or focus) fans them out and pauses their timers; swipe down to dismiss one.
 * One polite live region announces each message (purpose: feedback).
 */
export function Toaster() {
  const toasts = toastStore.use();
  const [expanded, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [hiddenPage, setHiddenPage] = useState(document.hidden);
  const ordered = [...toasts].reverse();

  useEffect(() => {
    const on = () => setHiddenPage(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  useEffect(() => {
    if (toasts.length === 0) setExpanded(false);
  }, [toasts.length]);

  const onHeight = (id: number, h: number) => setHeights((m) => (m[id] === h ? m : { ...m, [id]: h }));
  const live = ordered.filter((t) => !t.leaving);
  const h = (t: Toast | undefined) => (t ? (heights[t.id] ?? 52) : 52);
  const offsets: number[] = [];
  live.forEach((_, i) => offsets.push(i === 0 ? 0 : offsets[i - 1]! + h(live[i - 1]) + GAP));
  const shown = Math.min(live.length, VISIBLE);
  const stackH = expanded ? (offsets[shown - 1] ?? 0) + h(live[shown - 1]) : h(live[0]) + Math.max(0, shown - 1) * PEEK;
  return (
    <section aria-label="Notifications" className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] wide:pb-6">
      <ol
        role="status"
        aria-live="polite"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setExpanded(false)}
        style={{ height: live.length ? stackH : 0 }}
        className="jv-toaster pointer-events-auto relative w-full max-w-[360px]"
      >
        {ordered.map((t) => {
          const i = live.indexOf(t);
          return <ToastCard key={t.id} t={t} index={i < 0 ? 0 : i} offset={offsets[i] ?? 0} expanded={expanded} paused={expanded || hiddenPage} onHeight={onHeight} />;
        })}
      </ol>
    </section>
  );
}
