import { z } from "zod";
import { TableContentSchema, type Artifact } from "@superskill/protocol";

export type ArtifactKind = Artifact["kind"];

/** Per-kind content contract: validation + on-disk encoding (registry; add a kind = add an entry). */
export interface ArtifactKindHandler {
  ext: string;
  parse(content: unknown): { ok: true; value: unknown } | { ok: false; error: string };
  encode(value: unknown): string;
  decode(raw: string): unknown;
}

/** The daemon is stricter than readers: a stored table has at least one column. */
const TableSchema = TableContentSchema.extend({ columns: TableContentSchema.shape.columns.min(1) });

/** Vega-Lite specs must inline their data: any remote `url` would be a network fetch from the app. */
function hasRemoteUrl(v: unknown, depth = 0): boolean {
  const MAX_DEPTH = 50;
  if (depth > MAX_DEPTH || v === null || typeof v !== "object") return false;
  if (Array.isArray(v)) return v.some((x) => hasRemoteUrl(x, depth + 1));
  return Object.entries(v as Record<string, unknown>).some(([k, x]) => (k === "url" && typeof x === "string") || hasRemoteUrl(x, depth + 1));
}

const text = (ext: string): ArtifactKindHandler => ({
  ext,
  parse: (c) => (typeof c === "string" ? { ok: true, value: c } : { ok: false, error: "content must be a string" }),
  encode: (v) => String(v),
  decode: (raw) => raw,
});

const json = (parse: ArtifactKindHandler["parse"]): ArtifactKindHandler => ({
  ext: "json",
  parse,
  encode: (v) => JSON.stringify(v),
  decode: (raw) => JSON.parse(raw) as unknown,
});

/** Agents often send JSON as a string; accept both. */
function asJson(c: unknown): unknown {
  if (typeof c !== "string") return c;
  try {
    return JSON.parse(c) as unknown;
  } catch {
    return c;
  }
}

export const ARTIFACT_KINDS: Record<ArtifactKind, ArtifactKindHandler> = {
  markdown: text("md"),
  html: text("html"),
  table: json((c) => {
    const r = TableSchema.safeParse(asJson(c));
    return r.success ? { ok: true, value: r.data } : { ok: false, error: "table content must be {columns: string[], rows: (string|number|null)[][]}" };
  }),
  chart: json((c) => {
    const v = asJson(c);
    if (!v || typeof v !== "object" || Array.isArray(v)) return { ok: false, error: "chart content must be a Vega-Lite spec object" };
    if (hasRemoteUrl(v)) return { ok: false, error: "chart specs must inline their data (no `url` fields)" };
    return { ok: true, value: v };
  }),
};
