import { useState, type KeyboardEvent } from "react";
import { SectionHeader } from "../../shared/ui/SectionHeader";
import { SearchField } from "../../shared/ui/SearchField";
import { Sheet } from "../../shared/ui/Sheet";
import { closePalette, paletteOpen } from "./paletteStore";
import { usePaletteItems, type PaletteItem } from "./usePaletteItems";

const GROUPS: PaletteItem["group"][] = ["Actions", "Go to"];

/** Move focus between result rows with the arrow keys; Up from the first row returns to search. */
function onListKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const root = e.currentTarget.closest("[data-palette]");
  const rows = [...(root?.querySelectorAll<HTMLElement>("[data-palette-row]") ?? [])];
  const i = rows.indexOf(document.activeElement as HTMLElement);
  const next = i + (e.key === "ArrowDown" ? 1 : -1);
  if (next < 0) root?.querySelector<HTMLInputElement>("input")?.focus();
  else rows[Math.min(next, rows.length - 1)]?.focus();
}

/** Search actions and places; Enter runs the first match. */
export function CommandPalette() {
  const open = paletteOpen.use();
  const [query, setQuery] = useState("");
  const items = usePaletteItems(query);
  const close = () => {
    closePalette();
    setQuery("");
  };
  const run = (item: PaletteItem) => {
    close();
    item.run();
  };
  return (
    <Sheet open={open} onClose={close} title="Commands" bare>
      <div data-palette className="flex flex-col gap-3 px-3 pt-3 pb-4" onKeyDown={onListKeys}>
        <SearchField
          label="Search commands"
          placeholder="Run an action or go somewhere"
          value={query}
          onChange={setQuery}
          data-autofocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && items[0]) run(items[0]);
          }}
        />
        {items.length === 0 ? <p className="px-3 py-6 text-sm text-muted">Nothing matches “{query}”.</p> : null}
        {GROUPS.map((group) => {
          const rows = items.filter((i) => i.group === group);
          if (rows.length === 0) return null;
          return (
            <section key={group} aria-label={group}>
              <SectionHeader className="px-3" count={rows.length}>{group}</SectionHeader>
              <ul>
                {rows.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-palette-row
                      onClick={() => run(item)}
                      className="pressable flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2 pointer-fine:min-h-10"
                    >
                      <item.icon className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-base">{item.label}</span>
                      {item.hint ? <span className="truncate text-xs text-subtle">{item.hint}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
