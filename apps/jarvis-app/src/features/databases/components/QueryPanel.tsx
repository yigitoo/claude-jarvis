import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Copy, Lock, Play, Square } from "lucide-react";
import type { DbConnection, DbQueryResponse, DbResult } from "@superskill/protocol";
import { DB_ROW_LIMIT_DEFAULT } from "@superskill/protocol";
import { isAbort } from "../../../shared/api/errors";
import { cx } from "../../../shared/lib/cx";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { Notice } from "../../../shared/ui/Notice";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { SwitchControl } from "../../../shared/ui/Switch";
import { durationLabel, rowsLabel, toTsv } from "../format";
import { useRunQuery } from "../hooks";
import { QueryEditor, type SqlSchema } from "./QueryEditor";
import { DocumentList, ResultGrid } from "./ResultGrid";

type Confirm = Extract<DbQueryResponse, { kind: "confirm" }>;
const LIMITS = [100, 200, 1000, 5000];
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * The query editor and its results. Reads run at once; a write (with writes on) comes back as
 * a confirmation with its risk, and runs only after you say yes here.
 */
export function QueryPanel({ conn, database, text, onText, schema }: { conn: DbConnection; database: string | null; text: string; onText: (t: string) => void; schema: SqlSchema }) {
  const run = useRunQuery(conn.id);
  const [limit, setLimit] = useState(DB_ROW_LIMIT_DEFAULT);
  const [writes, setWrites] = useState(false);
  const [result, setResult] = useState<{ result: DbResult; write: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [view, setView] = useState<"grid" | "json">("grid");
  const abort = useRef<AbortController | null>(null);

  const go = (confirmToken?: string) => {
    const query = text.trim();
    if (!query || run.isPending) return;
    abort.current = new AbortController();
    setError(null);
    run.mutate(
      { req: { query, ...(database ? { database } : {}), allowWrites: conn.allowWrites && writes, limit, ...(confirmToken ? { confirmToken } : {}) }, signal: abort.current.signal },
      {
        onSuccess: (r) => {
          if (r.kind === "confirm") setConfirm(r);
          else {
            setResult({ result: r.result, write: r.write });
            if (r.write) toast(r.result.affectedRows !== null ? `${rowsLabel(r.result.affectedRows)} changed` : "Done", "success");
          }
        },
        onError: (e) => {
          if (!isAbort(e)) setError(e.message);
        },
      },
    );
  };

  const meta = result ? [result.result.affectedRows !== null && result.write ? `${rowsLabel(result.result.affectedRows)} changed` : rowsLabel(result.result.rows.length, result.result.truncated), durationLabel(result.result.durationMs)] : [];
  const docs = result?.result.documents;
  const editorLabel = conn.engine === "mongodb" ? "MongoDB command (JSON)" : "SQL query";
  const shortcut = isMac ? "⌘↵" : "Ctrl+↵";
  const limitOptions = useMemo(() => LIMITS.map((n) => ({ value: String(n), label: `${n.toLocaleString()} rows` })), []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="h-[clamp(9rem,32vh,18rem)] shrink-0 border-b border-line bg-[var(--code-bg)]">
        <QueryEditor value={text} onChange={onText} onRun={() => go()} engine={conn.engine} schema={schema} label={editorLabel} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        {run.isPending ? (
          <Button size="sm" variant="secondary" onClick={() => abort.current?.abort()}>
            <Square className="size-3.5" aria-hidden="true" /> Stop
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={() => go()} disabled={!text.trim()} title={`Run (${shortcut})`}>
            <Play className="size-3.5" aria-hidden="true" /> Run <kbd className="font-sans text-[10.5px] opacity-70 max-sm:hidden">{shortcut}</kbd>
          </Button>
        )}
        <SelectPill label="Row limit" value={String(limit)} onChange={(v) => setLimit(Number(v))} options={limitOptions} />
        {conn.allowWrites ? (
          <label className={cx("flex items-center gap-2 rounded-md px-2 py-1 text-xs", writes ? "bg-danger-soft text-danger-text" : "text-muted")}>
            <SwitchControl checked={writes} onChange={setWrites} label="Allow writes for this query" />
            Writes {writes ? "on" : "off"}
          </label>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted" title="Allow writes in the connection's settings to change data">
            <Lock className="size-3.5" aria-hidden="true" /> Read-only
          </span>
        )}
        <span className="ml-auto flex items-center gap-2 text-xs text-muted tabular-nums" role="status">
          {run.isPending ? "Running…" : meta.join(" · ")}
        </span>
        {result && result.result.columns.length ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void navigator.clipboard?.writeText(toTsv(result.result.columns, result.result.rows)).then(() => toast("Copied as tab-separated text", "success"))}
            title="Copy the results (pastes into a spreadsheet)"
          >
            <Copy className="size-3.5" aria-hidden="true" /> Copy
          </Button>
        ) : null}
        {docs ? <Segmented label="Show results as" value={view} onChange={setView} className="w-40" options={[{ value: "grid", label: "Grid" }, { value: "json", label: "JSON" }]} /> : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {error ? (
          <div className="p-3">
            <Notice tone="danger" title="The query failed">
              <span className="font-mono text-xs break-words whitespace-pre-wrap">{error}</span>
            </Notice>
          </div>
        ) : !result ? (
          <p className="p-4 text-sm text-muted">
            {conn.engine === "mongodb" ? 'Write one command as JSON, e.g. {"collection": "users", "op": "find", "filter": {"active": true}}. Ops: find, aggregate, count, distinct' : "Write a query"}
            {conn.engine === "mongodb" && conn.allowWrites ? ", and with writes on insertOne/Many, updateOne/Many, replaceOne, deleteOne/Many, drop." : "."} Run it with {shortcut}.
          </p>
        ) : result.result.columns.length === 0 ? (
          <p className="p-4 text-sm text-muted">{result.write ? `Done. ${result.result.affectedRows !== null ? `${rowsLabel(result.result.affectedRows)} changed.` : ""}` : "No rows."}</p>
        ) : view === "json" && docs ? (
          <DocumentList documents={docs} />
        ) : (
          <ResultGrid result={result.result} className="flex-1" />
        )}
      </div>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        icon={AlertTriangle}
        tone={confirm?.risk === "high" ? "danger" : undefined}
        title={confirm?.risk === "high" ? "Run this risky write?" : "Run this write?"}
        description={
          confirm ? (
            <span className="flex flex-col gap-2">
              <span>
                {confirm.reason} on <b>{conn.name}</b>
                {database ? ` / ${database}` : ""}. It can't be undone from here.
              </span>
              <code className="block rounded-md bg-surface-2 px-2.5 py-2 font-mono text-xs break-words">{confirm.summary}</code>
            </span>
          ) : null
        }
        actions={
          <>
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant={confirm?.risk === "high" ? "danger" : "primary"}
            onClick={() => {
              const token = confirm?.token;
              setConfirm(null);
              if (token) go(token);
            }}
          >
            Run write
          </Button>
          </>
        }
      />
    </div>
  );
}
