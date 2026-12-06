/** What a file opens in when it is not text for the editor: a page, a table, a document or a picture. */
export type ViewerKind = "pdf" | "sheet" | "csv" | "docx" | "image";

const BY_EXT: Record<string, ViewerKind> = {
  pdf: "pdf",
  xlsx: "sheet",
  xlsm: "sheet",
  xls: "sheet",
  ods: "sheet",
  numbers: "sheet",
  csv: "csv",
  tsv: "csv",
  docx: "docx",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  avif: "image",
  bmp: "image",
  ico: "image",
};

/** The viewer for a path, or null when it opens in the editor (text, code, .txt, .svg source). */
export function viewerKind(path: string): ViewerKind | null {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot > 0 ? (BY_EXT[name.slice(dot + 1)] ?? null) : null;
}

/** Image MIME types for a blob: URL; the bytes come as application/octet-stream. */
export function imageMime(path: string): string {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return ext === "jpg" ? "image/jpeg" : ext === "ico" ? "image/x-icon" : `image/${ext}`;
}

export const VIEWER_LABEL: Record<ViewerKind, string> = { pdf: "PDF", sheet: "Spreadsheet", csv: "Table", docx: "Document", image: "Image" };
