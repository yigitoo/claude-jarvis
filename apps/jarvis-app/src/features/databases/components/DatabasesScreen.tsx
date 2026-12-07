import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Database, FolderSearch, History, Lock, Pencil, Plug, Plus, RefreshCw, Table2, TerminalSquare, Trash2, XCircle } from "lucide-react";
import type { DbConnection, DbEngine } from "@superskill/protocol";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { IconButton } from "../../../shared/ui/IconButton";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { Skeleton } from "../../../shared/ui/Skeleton";
import "../../code/code.css";
import { connectionWhere, durationLabel, ENGINE_LABEL, historyLine, starterQuery } from "../format";
import { useClearHistory, useDbColumns, useDbConnectionMutations, useDbConnections, useDbDatabases, useDbHistory, useDbObjects, useDbRows, useDiscoveredDbConnections, useTestConnection } from "../hooks";
import { ConnectionSheet } from "./ConnectionSheet";
import { ImportSheet } from "./ImportSheet";
import { QueryPanel } from "./QueryPanel";
import type { SqlSchema } from "./QueryEditor";
import { ResultGrid, type SortState } from "./ResultGrid";
import { SchemaTree, type ObjectRef } from "./SchemaTree";

type Tab = "data" | "query" | "history";
/** On a phone one pane shows at a time. */
type Pane = "list" | "tree" | "main";
const PAGE = 100;

const ENGINE_DOT: Record<DbEngine, string> = { postgres: "bg-[oklch(0.62_0.1_250)]", mysql: "bg-[oklch(0.7_0.12_70)]", mongodb: "bg-[oklch(0.64_0.13_150)]", sqlite: "bg-[oklch(0.6_0.02_250)]" };

/** A client for the databases you connect: browse tables, page through rows, run queries. */
export function DatabasesScreen() {
  const wide = useIsWide();
  const conns = useDbConnections();
  const found = useDiscoveredDbConnections(conns.data?.length === 0);
  const [connId, setConnId] = useState<string | null>(null);
  const [database, setDatabase] = useState<string | null>(null);
  const [object, setObject] = useState<ObjectRef | null>(null);
  const [tab, setTab] = useState<Tab>("data");
  const [pane, setPane] = useState<Pane>("list");
  const [sheet, setSheet] = useState<{ editing: DbConnection | null } | null>(null);
  const [importing, setImporting] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const list = conns.data ?? [];
  const conn = list.find((c) => c.id === connId) ?? (wide ? (list[0] ?? null) : null);

  const choose = (c: DbConnection) => {
    setConnId(c.id);
    setDatabase(null);
    setObject(null);
    setTab("data");
    setPane("tree");
  };
  const openObject = (o: ObjectRef) => {
    setObject(o);
    if (tab === "history") setTab("data");
    if (conn && !drafts[conn.id]) setDrafts((d) => ({ ...d, [conn.id]: starterQuery(conn.engine, o.object, o.schema) }));
    setPane("main");
  };

  const header = (
    <ScreenHeader
      title="Databases"
      backHref={null}
      actions={
        <span className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setImporting(true)} title="Connections written in your projects' .env, docker-compose and SQLite files">
            <FolderSearch className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">From projects</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => setSheet({ editing: null })}>
            <Plus className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">New connection</span>
          </Button>
        </span>
      }
    />
  );

  if (conns.isError)
    return (
      <div className="code-screen flex h-full min-h-0 flex-col">
        {header}
        <div className="p-4">
          <Notice tone="danger" title="Couldn't load your connections" action={<Button size="sm" onClick={() => void conns.refetch()}>Try again</Button>}>
            {conns.error.message}
          </Notice>
        </div>
      </div>
    );

  const empty = !conns.isPending && list.length === 0;
  const freshFound = (found.data ?? []).filter((c) => !c.added).length;
  const showList = wide || pane === "list" || !conn;
  const showMain = wide || (pane !== "list" && !!conn);

  return (
    <div className="code-screen flex h-full min-h-0 flex-col">
      {header}
      {conns.isPending ? (
        <div className="flex gap-3 p-4">
          <Skeleton className="h-64 w-72 rounded-lg" />
          <Skeleton className="h-64 flex-1 rounded-lg max-wide:hidden" />
        </div>
      ) : empty ? (
        <div className="p-4">
          <EmptyState
            icon={Database}
            title="No databases yet"
            action={
              <span className="flex flex-wrap justify-center gap-2">
                {freshFound ? <Button variant="primary" onClick={() => setImporting(true)}>Add {freshFound} from your projects</Button> : null}
                <Button variant={freshFound ? "secondary" : undefined} onClick={() => setSheet({ editing: null })}>
                  Add a connection
                </Button>
              </span>
            }
          >
            {freshFound ? `Jarvis found ${freshFound} connection${freshFound === 1 ? "" : "s"} in your projects' .env, docker-compose and SQLite files. ` : "Connect PostgreSQL, MySQL, MongoDB or a SQLite file on the hub. "}
            Passwords go into your encrypted vault, and every connection starts read-only.
          </EmptyState>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {showList && (wide || pane === "list" || !conn) ? (
            <aside aria-label="Connections" className={cx("flex min-h-0 flex-col border-line", wide ? "w-72 shrink-0 border-r" : "w-full")}>
              <ConnectionList conns={list} selected={conn?.id ?? null} onSelect={choose} />
              {wide && conn ? (
                <div className="flex min-h-0 flex-1 flex-col border-t border-line pt-2">
                  <TreePane conn={conn} database={database} setDatabase={(db) => (setDatabase(db), setObject(null))} object={object} onSelect={openObject} />
                </div>
              ) : null}
            </aside>
          ) : null}
          {!wide && pane === "tree" && conn ? (
            <section aria-label={conn.name} className="flex min-h-0 w-full flex-col">
              <PaneBar title={conn.name} onBack={() => setPane("list")} actions={<Button size="sm" variant="secondary" onClick={() => (setTab("query"), setPane("main"))}><TerminalSquare className="size-3.5" aria-hidden="true" /> Query</Button>} />
              <TreePane conn={conn} database={database} setDatabase={(db) => (setDatabase(db), setObject(null))} object={object} onSelect={openObject} />
            </section>
          ) : null}
          {showMain && conn && (wide || pane === "main") ? (
            <MainPane
              conn={conn}
              database={database}
              object={object}
              tab={tab}
              setTab={setTab}
              onBack={wide ? null : () => setPane("tree")}
              onEdit={() => setSheet({ editing: conn })}
              onDeleted={() => {
                setConnId(null);
                setPane("list");
              }}
              draft={drafts[conn.id] ?? starterQuery(conn.engine, object?.object ?? null, object?.schema ?? null)}
              setDraft={(t) => setDrafts((d) => ({ ...d, [conn.id]: t }))}
            />
          ) : null}
        </div>
      )}
      <ImportSheet open={importing} onClose={() => setImporting(false)} onImported={(c) => (wide ? setConnId(c.id) : undefined)} />
      <ConnectionSheet open={!!sheet} editing={sheet?.editing ?? null} onClose={() => setSheet(null)} onSaved={(c) => (sheet?.editing ? null : choose(c))} />
    </div>
  );
}

function PaneBar({ title, onBack, actions }: { title: string; onBack: () => void; actions?: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line px-2 py-1.5">
      <IconButton label="Back" onClick={onBack}>
        <ArrowLeft className="size-4.5" aria-hidden="true" />
      </IconButton>
      <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h2>
      {actions}
    </div>
  );
}

function ConnectionList({ conns, selected, onSelect }: { conns: DbConnection[]; selected: string | null; onSelect: (c: DbConnection) => void }) {
  return (
    <ul className="flex shrink-0 flex-col gap-0.5 overflow-y-auto p-1.5 max-wide:flex-1">
      {conns.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onSelect(c)}
            aria-current={c.id === selected ? "true" : undefined}
            className={cx("pressable flex w-full items-center gap-3 rounded-md px-2.5 py-2.5 text-left hover:bg-surface-2 pointer-fine:py-2", c.id === selected && "bg-surface-2")}
          >
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 ring-1 ring-line">
              <span className={cx("size-2.5 rounded-full", ENGINE_DOT[c.engine])} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{c.name}</span>
                {c.allowWrites ? null : <Lock className="size-3 shrink-0 text-subtle" aria-label="Read-only" />}
              </span>
              <span className="block truncate font-mono text-[11px] text-subtle">
                {ENGINE_LABEL[c.engine]} · {connectionWhere(c)}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-subtle wide:hidden" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function TreePane({ conn, database, setDatabase, object, onSelect }: { conn: DbConnection; database: string | null; setDatabase: (db: string | null) => void; object: ObjectRef | null; onSelect: (o: ObjectRef) => void }) {
  const dbs = useDbDatabases(conn.id);
  const objects = useDbObjects(conn.id, database);
  const current = database ?? dbs.data?.current ?? conn.database;
  const options = (dbs.data?.databases ?? (current ? [current] : [])).map((d) => ({ value: d, label: d }));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {conn.engine !== "sqlite" && options.length > 0 ? (
        <div className="flex items-center gap-2 px-3 pb-2">
          <SelectPill label="Database" value={current ?? ""} onChange={(v) => setDatabase(v === conn.database ? null : v)} options={options} icon={<Database className="size-3.5" aria-hidden="true" />} className="min-w-0 flex-1" />
          <IconButton label="Reload tables" onClick={() => void objects.refetch()}>
            <RefreshCw className={cx("size-3.5", objects.isFetching && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {objects.isError ? (
          <div className="px-3">
            <Notice tone="danger" title="Couldn't open it" action={<Button size="sm" onClick={() => void objects.refetch()}>Try again</Button>}>
              <span className="break-words">{objects.error.message}</span>
            </Notice>
          </div>
        ) : (
          <SchemaTree tree={objects.data} loading={objects.isPending} selected={object} onSelect={onSelect} />
        )}
      </div>
    </div>
  );
}

function MainPane(p: {
  conn: DbConnection;
  database: string | null;
  object: ObjectRef | null;
  tab: Tab;
  setTab: (t: Tab) => void;
  onBack: (() => void) | null;
  onEdit: () => void;
  onDeleted: () => void;
  draft: string;
  setDraft: (t: string) => void;
}) {
  const { conn, database, object, tab, setTab } = p;
  const { remove } = useDbConnectionMutations();
  const test = useTestConnection();
  const objects = useDbObjects(conn.id, database);
  // Completion in the editor: every table of the open database (columns load as you browse).
  const schema = useMemo<SqlSchema>(() => {
    const out: SqlSchema = {};
    for (const s of objects.data?.schemas ?? []) for (const o of s.objects) out[objects.data!.schemas.length > 1 && s.name !== "public" ? `${s.name}.${o.name}` : o.name] = [];
    return out;
  }, [objects.data]);

  const runTest = () =>
    test.mutate(conn.id, {
      onSuccess: (r) => toast(r.ok ? `${conn.name}: connected in ${r.latencyMs} ms` : `${conn.name}: ${r.error ?? "failed"}`, r.ok ? "success" : "danger"),
    });

  return (
    <section aria-label={object ? object.object : conn.name} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        {p.onBack ? (
          <IconButton label="Back to tables" onClick={p.onBack}>
            <ArrowLeft className="size-4.5" aria-hidden="true" />
          </IconButton>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-medium">
            {object ? <span className="wide:hidden">{conn.name} / </span> : conn.name}
            {object ? <span className="font-mono text-muted">{object.schema && object.schema !== database && objects.data && objects.data.schemas.length > 1 ? `${object.schema}.` : ""}{object.object}</span> : null}
          </h2>
        </div>
        <Segmented
          label="View"
          value={tab}
          onChange={setTab}
          className="order-last w-full sm:order-none sm:w-64"
          options={[
            { value: "data", label: "Data" },
            { value: "query", label: "Query" },
            { value: "history", label: "History" },
          ]}
        />
        <div className="flex items-center gap-0.5">
          <IconButton label="Test connection" onClick={runTest} disabled={test.isPending}>
            {test.data && !test.isPending ? test.data.ok ? <CheckCircle2 className="size-4 text-signal" aria-hidden="true" /> : <XCircle className="size-4 text-danger" aria-hidden="true" /> : <Plug className="size-4" aria-hidden="true" />}
          </IconButton>
          <IconButton label="Edit connection" onClick={p.onEdit}>
            <Pencil className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Delete connection"
            onClick={() =>
              deleteAfterConfirm({ title: `Delete ${conn.name}?`, description: "Its saved settings and query history go. A password saved for it leaves the vault too; the database itself is not touched.", confirmLabel: "Delete" }, () =>
                remove.mutate(conn.id, { onSuccess: p.onDeleted }),
              )
            }
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      {tab === "data" ? (
        object ? (
          <DataPanel key={`${conn.id}/${database}/${object.schema}/${object.object}`} conn={conn} database={database} object={object} />
        ) : (
          <div className="p-4">
            <EmptyState icon={Table2} title="Pick a table" compact>
              Choose a table{conn.engine === "mongodb" ? " or collection" : ""} to page through its rows, or open Query.
            </EmptyState>
          </div>
        )
      ) : tab === "query" ? (
        <QueryPanel conn={conn} database={database} text={p.draft} onText={p.setDraft} schema={schema} />
      ) : (
        <HistoryPanel
          conn={conn}
          onPick={(q) => {
            p.setDraft(q);
            setTab("query");
          }}
        />
      )}
    </section>
  );
}

function DataPanel({ conn, database, object }: { conn: DbConnection; database: string | null; object: ObjectRef }) {
  const [offset, setOffset] = useState(0);
  const [sort, setSort] = useState<SortState | null>(null);
  const columns = useDbColumns(conn.id, database, object.schema, object.object);
  const ref = { ...(database ? { database } : {}), ...(object.schema ? { schema: object.schema } : {}), object: object.object, offset, limit: PAGE, ...(sort ? { sort: sort.column, dir: sort.dir } : {}) };
  const rows = useDbRows(conn.id, ref);
  const data = rows.data;
  const total = data?.total ?? null;
  const last = data ? offset + data.rows.length : offset;
  const onSort = (column: string) => {
    setOffset(0);
    setSort((s) => (s?.column === column ? (s.dir === "asc" ? { column, dir: "desc" } : null) : { column, dir: "asc" }));
  };
  const pk = columns.data?.filter((c) => c.primaryKey).map((c) => c.name) ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {rows.isError ? (
        <div className="p-3">
          <Notice tone="danger" title="Couldn't read the rows" action={<Button size="sm" onClick={() => void rows.refetch()}>Try again</Button>}>
            <span className="font-mono text-xs break-words">{rows.error.message}</span>
          </Notice>
        </div>
      ) : !data ? (
        <Skeleton className="m-3 h-64 rounded-md" />
      ) : data.columns.length === 0 ? (
        <p className="p-4 text-sm text-muted">Empty: nothing in {object.object} yet.</p>
      ) : (
        <ResultGrid result={data} sort={sort} onSort={onSort} firstRow={offset + 1} className={cx("flex-1", rows.isFetching && "opacity-70 transition-opacity")} />
      )}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-3 py-1.5 text-xs text-muted">
        <span className="tabular-nums" role="status">
          {data && data.rows.length ? `${(offset + 1).toLocaleString()}–${last.toLocaleString()}` : "0"}
          {total !== null ? ` of ${data?.totalEstimated ? "~" : ""}${total.toLocaleString()}` : ""}
          {data ? ` · ${durationLabel(data.durationMs)}` : ""}
        </span>
        {pk.length ? <span className="truncate max-sm:hidden">Key: <span className="font-mono">{pk.join(", ")}</span></span> : null}
        <span className="ml-auto flex items-center gap-1">
          <IconButton label="Previous page" disabled={offset === 0 || rows.isFetching} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton label="Next page" disabled={!data?.truncated || rows.isFetching} onClick={() => setOffset(offset + PAGE)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </IconButton>
        </span>
      </div>
    </div>
  );
}

function HistoryPanel({ conn, onPick }: { conn: DbConnection; onPick: (q: string) => void }) {
  const history = useDbHistory(conn.id);
  const clear = useClearHistory(conn.id);
  const now = useNow(30_000);
  const items = history.data ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2">
        <span className="text-xs text-muted">{items.length === 1 ? "Your last query" : `Your last ${items.length} queries`} on {conn.name}, kept on the hub for your devices.</span>
        {items.length ? (
          <Button size="sm" variant="ghost" onClick={() => clear.mutate()} disabled={clear.isPending}>
            Clear
          </Button>
        ) : null}
      </div>
      {history.isPending ? (
        <Skeleton className="mx-3 h-40 rounded-md" />
      ) : items.length === 0 ? (
        <div className="p-4">
          <EmptyState icon={History} title="No queries yet" compact>
            Queries you run here show up in this list. Tap one to run it again.
          </EmptyState>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
          {items.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => onPick(h.query)} className="pressable flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                {h.ok ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-label="Succeeded" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" aria-label="Failed" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[12.5px]">{historyLine(h)}</span>
                  <span className="micro-label mt-0.5 flex flex-wrap items-center gap-1.5">
                    <time dateTime={h.at}>{shortAgo(h.at, now)}</time>
                    {h.write ? <span className="text-danger-text">write</span> : null}
                    {h.database ? <span>· {h.database}</span> : null}
                    {h.ok && h.rows !== null ? <span>· {h.rows.toLocaleString()} rows</span> : null}
                    {h.durationMs !== null ? <span>· {durationLabel(h.durationMs)}</span> : null}
                    {h.error ? <span className="truncate text-danger-text">· {h.error}</span> : null}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
