import { useEffect, useRef } from "react";
import { Lock, X } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import type { FileTab } from "../session";
import { FileIcon } from "../fileIcons";

const nameOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);

/** Names that appear twice get their folder, as in VS Code. */
function labels(tabs: readonly FileTab[]): Map<string, string | undefined> {
  const count = new Map<string, number>();
  for (const t of tabs) count.set(nameOf(t.path), (count.get(nameOf(t.path)) ?? 0) + 1);
  return new Map(tabs.map((t) => [t.path, (count.get(nameOf(t.path)) ?? 0) > 1 ? t.path.slice(0, t.path.lastIndexOf("/")) || "/" : undefined]));
}

export function EditorTabs({ tabs, active, onSelect, onClose }: { tabs: readonly FileTab[]; active: string | null; onSelect: (path: string) => void; onClose: (path: string) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const hints = labels(tabs);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  return (
    <div ref={strip} role="tablist" aria-label="Open files" className="flex h-10 min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] pointer-fine:h-9">
      {tabs.map((t) => {
        const on = t.path === active;
        return (
          <div
            key={t.path}
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            title={t.path}
            onClick={() => onSelect(t.path)}
            onAuxClick={(e) => e.button === 1 && onClose(t.path)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onSelect(t.path);
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                const i = tabs.findIndex((x) => x.path === t.path) + (e.key === "ArrowRight" ? 1 : -1);
                const next = tabs[i];
                if (next) onSelect(next.path);
              }
            }}
            className={cx(
              "group relative flex shrink-0 cursor-default items-center gap-1.5 pr-1.5 pl-3 text-[13px] outline-none select-none focus-visible:ring-1 focus-visible:ring-signal focus-visible:ring-inset",
              on ? "bg-[var(--code-bg)] text-fg" : "text-muted hover:text-fg",
            )}
          >
            {on ? <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] bg-signal" /> : null}
            <FileIcon name={nameOf(t.path)} />
            {t.readOnly ? <Lock className="size-3 text-subtle" strokeWidth={2} aria-label="read-only" /> : null}
            <span className={cx("max-w-48 truncate", t.status === "error" && "text-danger-text")}>{nameOf(t.path)}</span>
            {hints.get(t.path) ? <span className="max-w-32 truncate text-xs text-subtle">{hints.get(t.path)}</span> : null}
            <button
              type="button"
              aria-label={t.dirty ? `Close ${nameOf(t.path)} (unsaved)` : `Close ${nameOf(t.path)}`}
              title={t.dirty ? "Unsaved changes" : "Close"}
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onClose(t.path);
              }}
              className="relative inline-flex size-7 items-center justify-center rounded text-subtle hover:bg-surface-3 hover:text-fg pointer-fine:size-5"
            >
              {t.dirty ? (
                <>
                  <span aria-hidden="true" className="size-2 rounded-full bg-fg group-hover:hidden" />
                  <X className="hidden size-3.5 group-hover:block" strokeWidth={2} aria-hidden="true" />
                </>
              ) : (
                <X className={cx("size-3.5", !on && "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100")} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
