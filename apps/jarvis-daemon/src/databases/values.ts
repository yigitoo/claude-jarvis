/** Longest text kept in one cell; the rest is cut with a note. */
export const CELL_MAX_CHARS = 10_000;
const BINARY_PREVIEW_BYTES = 32;

const clip = (s: string): string => (s.length > CELL_MAX_CHARS ? `${s.slice(0, CELL_MAX_CHARS)}… (${s.length} chars)` : s);

function binary(b: Uint8Array): string {
  const hex = Buffer.from(b.subarray(0, BINARY_PREVIEW_BYTES)).toString("hex");
  return b.length > BINARY_PREVIEW_BYTES ? `\\x${hex}… (${b.length} bytes)` : `\\x${hex}`;
}

/**
 * A driver value as a JSON value the app can show: dates as ISO text, 64-bit integers as text
 * (JSON numbers would lose digits), binary as a short hex preview, long text clipped. Objects
 * and arrays (json columns) stay structured, with the same rules inside.
 */
export function toCell(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined) return null;
  switch (typeof v) {
    case "string":
      return clip(v);
    case "number":
      return Number.isFinite(v) ? v : String(v);
    case "bigint":
      return v.toString();
    case "boolean":
      return v;
    case "object": {
      if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString();
      if (v instanceof Uint8Array) return binary(v);
      if (depth > 20) return "…";
      if (Array.isArray(v)) return v.slice(0, 1000).map((x) => toCell(x, depth + 1));
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = toCell(x, depth + 1);
      return out;
    }
    default:
      return String(v);
  }
}

export const toRow = (row: readonly unknown[]): unknown[] => row.map((c) => toCell(c));

/** Double-quoted SQL identifier (Postgres, SQLite). */
export const quoteIdent = (name: string): string => `"${name.replace(/"/g, '""')}"`;
/** Backquoted identifier (MySQL). */
export const quoteMysqlIdent = (name: string): string => `\`${name.replace(/`/g, "``")}\``;

/** Drops a trailing semicolon (and space) so the statement can be wrapped. */
export const trimStatement = (s: string): string => s.trim().replace(/;\s*$/, "");

export const elapsed = (start: number): number => Math.max(0, Math.round(performance.now() - start));
