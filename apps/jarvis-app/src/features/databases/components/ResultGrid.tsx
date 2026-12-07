import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, X } from "lucide-react";
import type { DbResult } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { IconButton } from "../../../shared/ui/IconButton";
import { cellText, compactJson, isNull, isNumeric } from "../format";

export interface SortState {
  column: string;
  dir: "asc" | "desc";
}

/**
 * Rows as a dense, scrollable table: sticky header, row numbers, NULL set apart from text,
 * numbers right-aligned. Headers sort when onSort is given; a click on a cell shows its whole
 * value (pretty JSON for objects) with a copy button.
 */
export function ResultGrid({ result, sort, onSort, firstRow = 1, className }: { result: DbResult; sort?: SortState | null; onSort?: (column: string) => void; firstRow?: number; className?: string }) {
  const [picked, setPicked] = useState<{ row: number; col: number } | null>(null);
  const value = picked ? result.rows[picked.row]?.[picked.col] : undefined;
  const pickedName = picked ? result.columns[picked.col]?.name : undefined;

  if (result.columns.length === 0) return null;

  return (
    <div className={cx("flex min-h-0 flex-col", className)}>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
        <table className="min-w-full border-separate border-spacing-0 font-mono text-[12.5px] leading-5">
          <thead>
            <tr>
              <th scope="col" className="sticky top-0 left-0 z-20 w-0 border-b border-line bg-surface px-2.5 py-1.5 text-right text-[11px] font-normal text-subtle">
                <span className="sr-only">Row</span>#
              </th>
              {result.columns.map((c) => {
                const active = sort?.column === c.name;
                const label = (
                  <>
                    <span className="truncate">{c.name}</span>
                    {c.type ? <span className="font-sans text-[10.5px] font-normal text-subtle">{c.type}</span> : null}
                    {active ? sort!.dir === "asc" ? <ArrowUp className="size-3 shrink-0" aria-hidden="true" /> : <ArrowDown className="size-3 shrink-0" aria-hidden="true" /> : null}
                  </>
                );
                return (
                  <th
                    key={c.name}
                    scope="col"
                    aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className="sticky top-0 z-10 max-w-72 border-b border-l border-line bg-surface p-0 text-left font-sans text-xs font-medium whitespace-nowrap text-fg"
                  >
                    {onSort ? (
                      <button type="button" onClick={() => onSort(c.name)} className="pressable flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left hover:bg-surface-2" title={`Sort by ${c.name}`}>
                        {label}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1.5 px-2.5 py-1.5">{label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, r) => (
              <tr key={r} className="group">
                <td className="sticky left-0 z-[1] border-b border-line/60 bg-surface px-2.5 text-right text-[11px] text-subtle tabular-nums group-hover:bg-surface-2">{firstRow + r}</td>
                {row.map((v, c) => {
                  const on = picked?.row === r && picked.col === c;
                  return (
                    <td
                      key={c}
                      onClick={() => setPicked(on ? null : { row: r, col: c })}
                      className={cx(
                        "max-w-72 cursor-pointer truncate border-b border-l border-line/60 px-2.5 py-1 whitespace-nowrap group-hover:bg-surface-2",
                        isNull(v) && "text-subtle italic",
                        isNumeric(v) && "text-right tabular-nums",
                        on && "bg-accent-soft ring-1 ring-focus ring-inset",
                      )}
                    >
                      {cellText(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {picked && pickedName !== undefined ? <CellDetail name={pickedName} value={value} onClose={() => setPicked(null)} /> : null}
    </div>
  );
}

function CellDetail({ name, value, onClose }: { name: string; value: unknown; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = isNull(value) ? "NULL" : typeof value === "string" ? value : typeof value === "object" ? JSON.stringify(value, null, 2) : compactJson(value);
  return (
    <div role="region" aria-label={`Value of ${name}`} className="flex max-h-48 shrink-0 flex-col border-t border-line bg-surface">
      <div className="flex items-center gap-2 px-3 py-1">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{name}</span>
        <IconButton
          label={copied ? "Copied" : "Copy value"}
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
        >
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        </IconButton>
        <IconButton label="Close value" onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      <pre className="min-h-0 flex-1 overflow-auto px-3 pb-2 font-mono text-xs leading-5 whitespace-pre-wrap break-all select-text">{text}</pre>
    </div>
  );
}

/** MongoDB results as the documents themselves. */
export function DocumentList({ documents }: { documents: readonly unknown[] }) {
  return (
    <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-3">
      {documents.map((d, i) => (
        <li key={i} className="rounded-md bg-surface p-3 ring-1 ring-line">
          <pre className="font-mono text-xs leading-5 whitespace-pre-wrap break-all select-text">{JSON.stringify(d, null, 2)}</pre>
        </li>
      ))}
    </ol>
  );
}
