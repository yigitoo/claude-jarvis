import type { LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../lib/cx";
import { layerFor } from "./Menu";

const GAP = 8;
const MENU_ITEMS = "[role=menuitem]:not(:disabled),[role=menuitemradio]:not(:disabled),[role=menuitemcheckbox]:not(:disabled)";
const EDGE = 8;

/**
 * A small panel anchored to the control that opened it. Opens above the anchor (the composer
 * sits at the bottom) and flips below when there is no room. Escape and outside clicks close it,
 * focus returns to the anchor. Grows from the anchor's edge (purpose: spatial).
 */
export function Popover({ anchor, open, onClose, label, children, className, side = "vertical" }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; label: string; children: ReactNode; className?: string; /** "right": beside the anchor, top edges aligned (a sidebar row); falls back to vertical when it doesn't fit. */ side?: "vertical" | "right" }) {
  const panel = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ position: "fixed", visibility: "hidden" });
  const [above, setAbove] = useState(true);
  const [beside, setBeside] = useState(false);

  useLayoutEffect(() => {
    if (!open || !anchor || !panel.current) return;
    const r = anchor.getBoundingClientRect();
    const h = panel.current.offsetHeight;
    const w = panel.current.offsetWidth;
    if (side === "right" && r.right + GAP + w <= window.innerWidth - EDGE) {
      setBeside(true);
      setStyle({ position: "fixed", left: r.right + GAP, top: Math.max(EDGE, Math.min(r.top - 6, window.innerHeight - h - EDGE)) });
      return;
    }
    setBeside(false);
    const up = r.top - GAP - h >= EDGE;
    setAbove(up);
    const left = Math.min(Math.max(EDGE, r.left), window.innerWidth - w - EDGE);
    setStyle({ position: "fixed", left, ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }) });
  }, [open, anchor, side]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor?.contains(t)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        anchor?.focus();
        return;
      }
      // A menu moves with the arrow keys, wrapping, as Menu does.
      const items = [...(panel.current?.querySelectorAll<HTMLElement>(MENU_ITEMS) ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (at < 0 || items.length === 0) return;
      const next = { ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      items[next]?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", onClose);
    panel.current?.querySelector<HTMLElement>("[aria-checked=true],[role=menuitemradio]:not(:disabled),[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", onClose);
    };
  }, [open, anchor, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      ref={panel}
      role="menu"
      aria-label={label}
      style={style}
      className={cx("jv-popover z-50 w-max max-w-[min(22rem,calc(100vw-1rem))] rounded-lg bg-surface p-2 shadow-float ring-1 ring-line", beside || !above ? "origin-top-left" : "origin-bottom-left", className)}
    >
      {children}
    </div>,
    layerFor(anchor),
  );
}

export interface PopoverOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Extra classes for the label (e.g. a colour). */
  labelClassName?: string;
  /** A leading icon, drawn in the label's colour. */
  icon?: LucideIcon;
}

/** A single-choice list inside a Popover: label, a quiet hint, a check on the current one. Arrow keys move. */
export function PopoverChoices<T extends string>({ value, options, onPick }: { value: T; options: PopoverOption<T>[]; onPick: (v: T) => void }) {
  return (
    // Arrow keys: a Popover around it handles them first; this covers a sheet (ContextSheet).
    <div
      className="flex flex-col"
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const list = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitemradio]:not(:disabled)")];
        const i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="menuitemradio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onPick(o.value)}
            className="pressable flex items-start gap-3 rounded-lg px-3 py-2 text-left outline-none hover:bg-surface-2 focus-visible:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {o.icon ? <o.icon className={cx("mt-0.5 size-4 shrink-0", o.labelClassName)} strokeWidth={1.75} aria-hidden="true" /> : null}
            <span className="min-w-0 flex-1">
              <span className={cx("block text-sm", on && "font-medium", o.labelClassName)}>{o.label}</span>
              {o.hint ? <span className="mt-0.5 block text-xs leading-snug text-muted">{o.hint}</span> : null}
            </span>
            <svg viewBox="0 0 16 16" className={cx("mt-0.5 size-4 shrink-0", on ? "text-fg" : "invisible")} aria-hidden="true">
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
