import { Link } from "wouter";
import { Pin } from "lucide-react";
import type { BrainPage } from "@superskill/protocol";
import { relative } from "../../../shared/lib/format";
import { brainHref } from "../hooks/useBrain";

/** One section of Memory as Claude shows its own: title, what it says, when it last changed. */
export function MemoryTable({ title, hint, pages, now, empty }: { title: string; hint: string; pages: readonly BrainPage[]; now: number; empty?: string }) {
  return (
    <section aria-label={title} className="flex flex-col">
      <header className="flex items-baseline gap-3 border-b border-line pb-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="min-w-0 truncate text-xs text-subtle">{hint}</p>
      </header>
      {pages.length === 0 ? (
        <p className="py-3.5 text-sm text-muted">{empty ?? "Nothing yet."}</p>
      ) : (
        <ul className="flex flex-col">
          {pages.map((p) => (
            <li key={p.slug} className="border-b border-line/60 last:border-b-0">
              <Link
                href={brainHref(p.slug)}
                className="pressable -mx-3 grid grid-cols-1 gap-x-6 gap-y-0.5 rounded-md px-3 py-3 hover:bg-surface-2 sm:grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)_auto] sm:items-baseline"
              >
                <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-medium">
                  {p.pinned ? <Pin className="size-3.5 shrink-0 text-signal" strokeWidth={2} aria-label="Kept for good" /> : null}
                  <span className="truncate">{p.title}</span>
                </span>
                <span className="truncate text-sm text-muted">{p.excerpt || "—"}</span>
                <time dateTime={p.updatedAt} className="shrink-0 text-xs text-subtle tabular-nums">
                  Updated {relative(p.updatedAt, now)}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
