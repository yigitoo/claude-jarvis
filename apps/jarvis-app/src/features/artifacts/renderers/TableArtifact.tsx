import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { TableContentSchema, type TableCell } from "../../../shared/api/schemas";
import { cx } from "../../../shared/lib/cx";
import { isNumericColumn, nextSort, sortRows, type SortState } from "../tableSort";
import { InvalidContent } from "./InvalidContent";
import type { ArtifactRendererProps } from "./types";

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const formatCell = (v: TableCell | undefined) => (v === null || v === undefined ? "-" : typeof v === "number" ? numberFormat.format(v) : v);

export default function TableArtifact({ content, artifact }: ArtifactRendererProps) {
  const parsed = useMemo(() => TableContentSchema.safeParse(content), [content]);
  const [sort, setSort] = useState<SortState | null>(null);
  const rows = useMemo(() => (parsed.success ? sortRows(parsed.data.rows, sort) : []), [parsed, sort]);
  if (!parsed.success) return <InvalidContent kind="table" />;
  const { columns } = parsed.data;
  const numeric = columns.map((_, i) => isNumericColumn(parsed.data.rows, i));

  return (
    <div className="overflow-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <caption className="sr-only">{artifact.title}</caption>
        <thead className="sticky top-0 z-10 bg-bg">
          <tr>
            {columns.map((c, i) => (
              <th
                key={c}
                scope="col"
                aria-sort={sort?.column === i ? sort.dir : "none"}
                className={cx("border-b border-line px-0 font-medium text-muted", numeric[i] ? "text-right" : "text-left")}
              >
                <button
                  type="button"
                  onClick={() => setSort((s) => nextSort(s, i))}
                  className={cx("inline-flex h-10 w-full items-center gap-1 px-4 hover:text-fg", numeric[i] && "flex-row-reverse")}
                >
                  {c}
                  {sort?.column === i ? (
                    sort.dir === "ascending" ? <ArrowUp className="size-3.5" aria-hidden="true" /> : <ArrowDown className="size-3.5" aria-hidden="true" />
                  ) : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="hover:bg-surface-2">
              {columns.map((c, i) => (
                <td key={c} className={cx("h-10 border-b border-line px-4 whitespace-nowrap", numeric[i] ? "text-right font-mono text-sm" : "text-left")}>
                  {formatCell(row[i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
