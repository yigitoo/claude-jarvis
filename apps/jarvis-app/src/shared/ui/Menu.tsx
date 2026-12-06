import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";
import { cx } from "../lib/cx";

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  /** Gets the trigger, for a follow-up picker anchored where the menu was. */
  onSelect: (trigger: HTMLElement | null) => void;
  disabled?: boolean;
  /** A quiet second line: the current value of a setting the item changes. */
  hint?: string;
  /** A rule above this item, starting a new group. */
  separated?: boolean;
  /** Destructive items read red. */
  tone?: "danger";
}

/** A one-letter shortcut per item: its first letter, or the next free letter of its label. */
export function menuKeys(labels: readonly string[]): (string | null)[] {
  const used = new Set<string>();
  return labels.map((l) => {
    const k = [...l.toUpperCase()].find((c) => /\p{L}/u.test(c) && !used.has(c)) ?? null;
    if (k) used.add(k);
    return k;
  });
}

/**
 * Where a floating panel goes: inside the open <dialog> its trigger sits in (the phone's drawer is a
 * modal dialog in the top layer, which would cover a panel in <body>), else <body>.
 */
export const layerFor = (el: Element | null): Element => el?.closest("dialog[open]") ?? document.body;

const GAP = 6;
const EDGE = 8;

/**
 * A small menu anchored to its trigger. "up" opens above (the bottom dock); "down" opens below
 * and flips up when there is no room, drawn in a portal so a scrolling list never clips it.
 * Arrow keys move, Escape and outside taps close, and focus returns to the trigger.
 */
export function Menu({
  label,
  trigger,
  items,
  triggerClassName,
  placement = "up",
  onOpenChange,
}: {
  label: string;
  trigger: ReactNode;
  items: MenuItem[];
  triggerClassName?: string;
  placement?: "up" | "down";
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const floating = placement === "down";

  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };

  useLayoutEffect(() => {
    if (!open || !floating || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const h = menu.current?.offsetHeight ?? 0;
    const below = r.bottom + GAP + h <= window.innerHeight - EDGE;
    setPos({ position: "fixed", right: Math.max(EDGE, window.innerWidth - r.right), ...(below ? { top: r.bottom + GAP } : { bottom: window.innerHeight - r.top + GAP }) });
  }, [open, floating]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    const away = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    if (floating) window.addEventListener("resize", away);
    (menu.current ?? root.current)?.querySelector<HTMLElement>("[role=menuitem]:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", away);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, floating]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const keys = menuKeys(items.map((i) => i.label));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      return close();
    }
    if (open && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = keys.indexOf(e.key.toLocaleUpperCase());
      const item = items[i];
      if (item && !item.disabled) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        // Back to the trigger first: the focused item is about to go, and a dialog opened by
        // the item returns focus to where it was.
        button.current?.focus();
        return item.onSelect(button.current);
      }
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    // The panel and the root both listen (the panel may be portaled): move once per key.
    e.stopPropagation();
    const list = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)") ?? [])];
    const i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
  };

  const panel = open ? (
    <div
      ref={menu}
      id={menuId}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      style={floating ? (pos ?? { position: "fixed", visibility: "hidden" }) : undefined}
      className={cx(
        // Grows out of the trigger (purpose: spatial), from the corner nearest it.
        "jv-popover z-50 flex min-w-52 flex-col rounded-lg bg-surface p-2 shadow-float ring-1 ring-line",
        floating ? (pos && "bottom" in pos ? "origin-bottom-right" : "origin-top-right") : "absolute bottom-full left-0 mb-2 min-w-56 origin-bottom-left",
      )}
    >
      {items.map(({ label: text, icon: Icon, onSelect, disabled, tone, hint, separated }, i) => (
        <div key={text} className="contents">
        {separated ? <div role="separator" className="mx-2 my-1.5 h-px bg-line" /> : null}
        <button
          type="button"
          role="menuitem"
          aria-keyshortcuts={keys[i] ?? undefined}
          disabled={disabled}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            button.current?.focus();
            onSelect(button.current);
          }}
          className={cx(
            "pressable flex min-h-11 items-center gap-3 rounded-md px-3 text-left text-sm whitespace-nowrap hover:bg-surface-2 focus-visible:bg-surface-2 disabled:opacity-40 pointer-fine:min-h-8",
            tone === "danger" && "text-danger-text",
          )}
        >
          <Icon className={cx("size-4.5 shrink-0 pointer-fine:size-4", tone === "danger" ? "text-danger-text" : "text-muted")} strokeWidth={1.75} aria-hidden="true" />
          {hint ? (
            <span className="flex flex-col py-1.5 leading-tight">
              {text}
              <span className="text-xs text-muted">{hint}</span>
            </span>
          ) : (
            text
          )}
          {keys[i] ? (
            <kbd className="ml-auto hidden min-w-5 rounded border border-line px-1 text-center font-sans text-[11px] leading-5 text-subtle pointer-fine:inline-block" aria-hidden="true">
              {keys[i]}
            </kbd>
          ) : null}
        </button>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(!open);
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {floating && panel ? createPortal(panel, layerFor(button.current)) : panel}
    </div>
  );
}
