import { useState } from "react";
import { ChevronRight, Eye, FileJson, Search, Table2 } from "lucide-react";
import type { DbObject, DbObjectTree } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { field } from "../../../shared/ui/fields";
import { Skeleton } from "../../../shared/ui/Skeleton";

export interface ObjectRef {
  schema: string | null;
  object: string;
  kind: DbObject["kind"];
}

const KIND_ICON = { table: Table2, view: Eye, collection: FileJson } as const;

/**
 * Schemas and their tables, views or collections. One schema opens by default (public, or the
 * only one); a filter narrows long lists. Keyboard: every row is a button.
 */
export function SchemaTree({ tree, loading, selected, onSelect }: { tree: DbObjectTree | undefined; loading: boolean; selected: ObjectRef | null; onSelect: (o: ObjectRef) => void }) {
  const [q, setQ] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const needle = q.trim().toLowerCase();
  if (loading) return <Skeleton className="mx-3 h-40 rounded-md" />;
  if (!tree) return null;
  const single = tree.schemas.length === 1;
  const total = tree.schemas.reduce((n, s) => n + s.objects.length, 0);
  // Big Postgres databases: start with only "public" open.
  const startClosed = (name: string) => !single && tree.schemas.length > 1 && name !== "public" && !needle;

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {total > 12 ? (
        <label className="relative mx-3 block">
          <span className="sr-only">Filter tables</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input className={cx(field, "py-1.5 pl-8 text-xs")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Filter ${total} objects`} />
        </label>
      ) : null}
      {total === 0 ? <p className="px-4 text-sm text-muted">No tables here yet.</p> : null}
      <ul className="flex flex-col pb-2" aria-label="Tables">
        {tree.schemas.map((s) => {
          const objects = needle ? s.objects.filter((o) => o.name.toLowerCase().includes(needle)) : s.objects;
          if (needle && objects.length === 0) return null;
          const isClosed = closed.has(s.name) !== startClosed(s.name);
          const list = (
            <ul className={cx("flex flex-col", !single && "pl-3")}>
              {objects.map((o) => {
                const Icon = KIND_ICON[o.kind];
                const on = selected?.object === o.name && selected.schema === s.name;
                return (
                  <li key={o.name}>
                    <button
                      type="button"
                      onClick={() => onSelect({ schema: s.name, object: o.name, kind: o.kind })}
                      aria-current={on ? "true" : undefined}
                      className={cx("pressable flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] hover:bg-surface-2 pointer-fine:py-1", on && "bg-surface-2 font-medium")}
                    >
                      <Icon className="size-3.5 shrink-0 text-subtle" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{o.name}</span>
                      {o.kind === "view" ? <span className="text-[10.5px] text-subtle">view</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          );
          if (single) return <li key={s.name} className="px-1.5">{list}</li>;
          return (
            <li key={s.name} className="px-1.5">
              <button
                type="button"
                aria-expanded={!isClosed}
                onClick={() =>
                  setClosed((prev) => {
                    const next = new Set(prev);
                    if (next.has(s.name)) next.delete(s.name);
                    else next.add(s.name);
                    return next;
                  })
                }
                className="pressable flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted hover:bg-surface-2"
              >
                <ChevronRight className={cx("size-3.5 transition-transform duration-150 motion-reduce:transition-none", !isClosed && "rotate-90")} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="tabular-nums text-subtle">{objects.length}</span>
              </button>
              {isClosed ? null : list}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
