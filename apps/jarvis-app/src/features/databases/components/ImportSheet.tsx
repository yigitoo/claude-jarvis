import { useEffect, useMemo, useState } from "react";
import { FolderSearch, KeyRound, RefreshCw } from "lucide-react";
import type { DiscoveredDbConnection, DbConnection } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { IconButton } from "../../../shared/ui/IconButton";
import { Notice } from "../../../shared/ui/Notice";
import { Sheet } from "../../../shared/ui/Sheet";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { ENGINE_LABEL } from "../format";
import { useDiscoveredDbConnections, useImportDbConnections } from "../hooks";

/** Where a found connection points, short: "localhost:5433 / shop" or the file. */
export function discoveredWhere(c: DiscoveredDbConnection): string {
  if (c.file) return c.file;
  const hp = c.host ? `${c.host}${c.port ? `:${c.port}` : ""}` : (c.urlRedacted ?? "");
  return c.database ? `${hp} / ${c.database}` : hp;
}

/**
 * Connections already written in your projects (.env files, docker-compose services, SQLite
 * files). The hub reads them; passwords go from the project files into the vault, never here.
 */
export function ImportSheet({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported?: (c: DbConnection) => void }) {
  const found = useDiscoveredDbConnections(open);
  const importer = useImportDbConnections();
  const list = found.data ?? [];
  const fresh = useMemo(() => list.filter((c) => !c.added), [list]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Everything not yet saved starts ticked.
  useEffect(() => {
    if (open) setPicked(new Set(fresh.map((c) => c.id)));
  }, [open, fresh]);

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; items: DiscoveredDbConnection[] }>();
    for (const c of list) {
      const g = m.get(c.project.id) ?? { name: c.project.name, items: [] };
      g.items.push(c);
      m.set(c.project.id, g);
    }
    return [...m.values()];
  }, [list]);

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const submit = () =>
    importer.mutate([...picked], {
      onSuccess: (r) => {
        if (r.imported[0]) onImported?.(r.imported[0]);
        if (!r.failed.length) onClose();
      },
    });

  return (
    <Sheet open={open} onClose={onClose} title="From your projects" description="Found in .env files, docker-compose services and SQLite files. Passwords go straight from those files into your vault." wide>
      <div className="flex flex-col gap-3 px-5 pt-2 pb-5">
        {found.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 rounded-md" />
            <Skeleton className="h-14 rounded-md" />
          </div>
        ) : found.isError ? (
          <Notice tone="danger" title="Couldn't look through your projects" action={<Button size="sm" onClick={() => void found.refetch()}>Try again</Button>}>
            {found.error.message}
          </Notice>
        ) : list.length === 0 ? (
          <p className="flex items-start gap-3 rounded-md bg-surface-2 px-3 py-3 text-sm text-muted">
            <FolderSearch className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>Nothing found. Jarvis looks for DATABASE_URL-style connection strings and DB_*, PG* or MYSQL_* settings in .env files, database services with published ports in docker-compose files, and SQLite files, in the projects on this computer.</span>
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.name} aria-label={g.name} className="flex flex-col gap-1">
              <h3 className="micro-label px-1">{g.name}</h3>
              <ul className="flex flex-col divide-y divide-line rounded-md bg-surface-2">
                {g.items.map((c) => (
                  <li key={c.id}>
                    <label className={cx("flex min-h-14 items-start gap-3 px-3 py-2.5", c.added ? "opacity-60" : "cursor-pointer")}>
                      <input type="checkbox" className="mt-1 size-4 shrink-0 accent-signal" checked={c.added || picked.has(c.id)} disabled={c.added} onChange={() => toggle(c.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-medium">{ENGINE_LABEL[c.engine]}</span>
                          <span className="min-w-0 truncate font-mono text-xs text-muted">{discoveredWhere(c)}</span>
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                          <span className="truncate font-mono">{c.source}</span>
                          {c.hasPassword ? (
                            <span className="inline-flex items-center gap-1">
                              <KeyRound className="size-3" aria-hidden="true" /> password
                            </span>
                          ) : null}
                          {c.added ? <span>already added</span> : null}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
        <div className="flex items-center justify-between gap-2 pt-1">
          <IconButton label="Look again" onClick={() => void found.refetch()} disabled={found.isFetching}>
            <RefreshCw className={cx("size-4", found.isFetching && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          </IconButton>
          <span className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="button" disabled={!picked.size || importer.isPending} loading={importer.isPending} onClick={submit}>
              {picked.size ? `Add ${picked.size}` : "Add"}
            </Button>
          </span>
        </div>
        <p className="text-xs text-subtle">Added connections start read-only. Hosts like "db" or "postgres" only resolve inside Docker: edit those to localhost after adding.</p>
      </div>
    </Sheet>
  );
}
