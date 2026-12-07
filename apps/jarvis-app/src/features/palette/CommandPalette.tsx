import { useState, type KeyboardEvent } from "react";
import { Command } from "cmdk";
import { Compass, CornerDownLeft, LayoutGrid, MessageSquare, X, Zap, type LucideIcon } from "lucide-react";
import { useModalDialog } from "../../shared/hooks/useModalDialog";
import { cx } from "../../shared/lib/cx";
import { closePalette, paletteOpen } from "./paletteStore";
import { usePaletteItems, type PaletteGroup, type PaletteItem, type PaletteTab } from "./usePaletteItems";

const TABS: { id: PaletteTab; label: string; icon: LucideIcon }[] = [
  { id: "all", label: "All", icon: LayoutGrid },
  { id: "conversations", label: "Chats", icon: MessageSquare },
  { id: "actions", label: "Actions", icon: Zap },
  { id: "pages", label: "Pages", icon: Compass },
];
const GROUPS: PaletteGroup[] = ["Needs attention", "Recent", "Actions", "Go to"];
/**
 * Before you type, "All" keeps each group short so every group shows in the first screen
 * (recent chats used to push Actions and Go to out of view); a tab or a query shows everything.
 */
const IDLE_LIMIT: Record<PaletteGroup, number> = { "Needs attention": 3, Recent: 3, Actions: 3, "Go to": 4 };

function Kbd({ children }: { children: string }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line px-1 font-sans text-[11px] text-muted">{children}</kbd>;
}

/**
 * Cmd+K: one centred menu for everything. Tabs narrow it (arrow keys or Tab switch them), cmdk
 * filters as you type, arrows move, Enter opens, Escape closes.
 */
export function CommandPalette() {
  const open = paletteOpen.use();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<PaletteTab>("all");
  const items = usePaletteItems();
  const close = () => {
    closePalette();
    setQuery("");
    setTab("all");
  };
  const { ref, onCancel } = useModalDialog(open, close);
  const run = (item: PaletteItem) => {
    close();
    item.run();
  };
  const step = (by: number) => setTab((t) => TABS[(TABS.findIndex((x) => x.id === t) + by + TABS.length) % TABS.length]!.id);
  const onKeyDown = (e: KeyboardEvent) => {
    // Left/right switch tabs only while the caret has nowhere to go.
    const caretFree = !query || (e.target instanceof HTMLInputElement && e.target.selectionStart === (e.key === "ArrowLeft" ? 0 : query.length));
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && caretFree) {
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    } else if (e.key === "Tab") {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    }
  };

  const shown = items.filter((i) => tab === "all" || i.tab === tab);
  const idle = !query && tab === "all";

  return (
    <dialog ref={ref} onCancel={onCancel} onClose={close} onClick={(e) => e.target === e.currentTarget && close()} aria-label="Command menu" className="jv-cmdk">
      {open ? (
        <Command label="Command menu" loop onKeyDown={onKeyDown} className="jv-cmdk-panel flex max-h-[min(36rem,76dvh)] flex-col overflow-hidden rounded-xl bg-surface shadow-float ring-1 ring-line">
          <div className="flex items-center gap-2 pt-3 pr-3 pl-5">
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Search"
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-subtle"
            />
            <button type="button" onClick={close} aria-label="Close" className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8">
              <X className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div role="tablist" aria-label="Show" className="flex gap-1 overflow-x-auto border-b border-line/70 px-4 pt-1 pb-3 [scrollbar-width:none]">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setTab(t.id)}
                className={cx("pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-colors duration-100", tab === t.id ? "bg-surface-3 font-medium text-fg" : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                <t.icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {t.label}
              </button>
            ))}
          </div>
          <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-2 [scroll-padding-block:0.5rem]">
            <Command.Empty className="px-3 py-10 text-center text-sm text-muted">No results for “{query}”.</Command.Empty>
            {GROUPS.map((group) => {
              let rows = shown.filter((i) => i.group === group);
              if (idle) rows = rows.slice(0, IDLE_LIMIT[group]);
              if (!rows.length) return null;
              return (
                <Command.Group key={group} heading={group} className="jv-cmdk-group">
                  {rows.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={item.id}
                      keywords={[item.label, item.context ?? "", item.keywords]}
                      onSelect={() => run(item)}
                      className="group/item flex min-h-12 cursor-default items-center gap-3 rounded-md px-3 text-fg/90 select-none data-[selected=true]:bg-surface-2 data-[selected=true]:text-fg pointer-fine:min-h-10"
                    >
                      <span className="relative shrink-0">
                        <item.icon className="size-4.5 text-muted" strokeWidth={1.75} aria-hidden="true" />
                        {item.dot ? <span className={cx("absolute -top-0.5 -right-0.5 size-1.5 rounded-full ring-2 ring-surface", item.dot === "danger" ? "bg-danger" : "bg-signal")} /> : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {item.label}
                        {item.context ? <span className="text-muted"> · {item.context}</span> : null}
                      </span>
                      {item.meta ? <span className={cx("shrink-0 text-xs group-data-[selected=true]/item:hidden", item.dot === "danger" ? "text-danger-text" : item.dot ? "text-signal-text" : "text-subtle")}>{item.meta}</span> : null}
                      <span className="hidden size-6 shrink-0 items-center justify-center rounded-md bg-fg text-bg group-data-[selected=true]/item:inline-flex" aria-hidden="true">
                        <CornerDownLeft className="size-3.5" strokeWidth={2.25} />
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              );
            })}
          </Command.List>
          <div className="hidden items-center gap-5 border-t border-line/70 px-5 py-2.5 text-xs text-muted pointer-fine:flex">
            <span className="flex items-center gap-1.5">Close <Kbd>esc</Kbd></span>
            <span className="flex items-center gap-1.5">Switch tab <Kbd>←</Kbd><Kbd>→</Kbd></span>
            <span className="flex items-center gap-1.5">Move <Kbd>↑</Kbd><Kbd>↓</Kbd></span>
            <span className="ml-auto flex items-center gap-1.5">Open <Kbd>↵</Kbd></span>
          </div>
        </Command>
      ) : null}
    </dialog>
  );
}
