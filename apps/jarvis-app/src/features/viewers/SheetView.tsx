import { useMemo, useState } from "react";
import { read, utils } from "xlsx";
import { cx } from "../../shared/lib/cx";

const MAX_ROWS = 5_000;
const MAX_COLS = 200;
/** Cells drawn at most: a wide sheet shows fewer rows so the page stays quick. */
const MAX_CELLS = 150_000;

/** Spreadsheet column letters: 0 -> A, 26 -> AA. */
export function colName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** An XLSX/XLS/ODS workbook or a CSV/TSV file as a grid, one tab per sheet. */
export default function SheetView({ data, path }: { data: ArrayBuffer; path: string }) {
  const book = useMemo(() => {
    const tsv = path.toLowerCase().endsWith(".tsv");
    if (tsv || path.toLowerCase().endsWith(".csv")) {
      const text = new TextDecoder().decode(data);
      return read(text, { type: "string", FS: tsv ? "\t" : undefined, raw: true, dense: true });
    }
    return read(data, { type: "array", dense: true, cellDates: true });
  }, [data, path]);
  const [sheet, setSheet] = useState(0);
  const name = book.SheetNames[Math.min(sheet, book.SheetNames.length - 1)]!;
  const rows = useMemo(() => utils.sheet_to_json<unknown[]>(book.Sheets[name]!, { header: 1, raw: false, blankrows: true, defval: "" }), [book, name]);
  const cols = Math.min(MAX_COLS, rows.reduce((m, r) => Math.max(m, r.length), 0));
  const limit = Math.min(MAX_ROWS, Math.max(100, Math.floor(MAX_CELLS / Math.max(1, cols))));
  const shown = rows.slice(0, limit);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="border-separate border-spacing-0 font-mono text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="sticky left-0 z-20 border-r border-b border-line bg-surface-2 px-2 py-1" />
              {Array.from({ length: cols }, (_, c) => (
                <th key={c} className="min-w-20 border-r border-b border-line bg-surface-2 px-2 py-1 font-medium text-subtle">
                  {colName(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                <th className="sticky left-0 border-r border-b border-line bg-surface-2 px-2 py-1 text-right font-medium text-subtle tabular-nums">{i + 1}</th>
                {Array.from({ length: cols }, (_, c) => {
                  const v = r[c];
                  const text = v === undefined || v === null ? "" : String(v);
                  return (
                    <td key={c} className={cx("max-w-80 truncate border-r border-b border-line px-2 py-1", /^-?[\d.,]+%?$/.test(text) && "text-right tabular-nums")} title={text.length > 40 ? text : undefined}>
                      {text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > limit ? <p className="px-3 py-2 text-xs text-subtle">Showing the first {limit.toLocaleString()} of {rows.length.toLocaleString()} rows.</p> : null}
        {rows.length === 0 ? <p className="px-3 py-6 text-sm text-subtle">This sheet is empty.</p> : null}
      </div>
      {book.SheetNames.length > 1 ? (
        <div role="tablist" aria-label="Sheets" className="flex h-9 shrink-0 items-stretch gap-px overflow-x-auto border-t border-line bg-surface-2 px-2">
          {book.SheetNames.map((n, i) => (
            <button key={n} type="button" role="tab" aria-selected={n === name} onClick={() => setSheet(i)} className={cx("shrink-0 px-3 text-xs", n === name ? "bg-bg font-medium text-fg" : "text-muted hover:text-fg")}>
              {n}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
