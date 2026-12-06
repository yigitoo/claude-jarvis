import type { Artifact } from "@superskill/protocol";

export interface ArtifactFormat {
  id: string;
  /** "HTML", "Markdown", "CSV"... shown on the card and in the menu. */
  label: string;
  ext: string;
  mime: string;
}

/** What each kind saves as: the first is the card's main Download. */
export const ARTIFACT_FORMATS: Record<Artifact["kind"], readonly ArtifactFormat[]> = {
  html: [{ id: "html", label: "HTML", ext: "html", mime: "text/html" }],
  markdown: [
    { id: "md", label: "Markdown", ext: "md", mime: "text/markdown" },
    { id: "txt", label: "Plain text", ext: "txt", mime: "text/plain" },
  ],
  table: [
    { id: "csv", label: "CSV", ext: "csv", mime: "text/csv" },
    { id: "json", label: "JSON", ext: "json", mime: "application/json" },
  ],
  chart: [{ id: "json", label: "Vega-Lite JSON", ext: "json", mime: "application/json" }],
};

/** A file name from the title: letters, digits and dashes, never empty. */
export function fileName(title: string, ext: string): string {
  const base = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "artifact"}.${ext}`;
}

const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** A table as CSV (RFC 4180 quoting). */
export function tableCsv(content: unknown): string {
  const t = content as { columns?: unknown[]; rows?: unknown[][] } | null;
  const lines = [(t?.columns ?? []).map(csvCell).join(",")];
  for (const r of t?.rows ?? []) lines.push(r.map(csvCell).join(","));
  return lines.join("\r\n");
}

/** The text of an artifact in one format; `html` is the report's HTML when the kind is html. */
export function artifactText(kind: Artifact["kind"], format: string, content: unknown, html?: string): string {
  if (kind === "html") return html ?? "";
  if (kind === "markdown") return typeof content === "string" ? content : "";
  if (kind === "table") return format === "csv" ? tableCsv(content) : JSON.stringify(content, null, 2);
  return JSON.stringify(content, null, 2);
}

/** Saves text as a file through the browser's (or the desktop app's) download. */
export function saveText(text: string, name: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
