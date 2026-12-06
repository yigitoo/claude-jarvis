import { useEffect, useState } from "react";
import mammoth from "mammoth";

const PAGE_CSS = `
  :root { color-scheme: light; }
  body { margin: 0; background: #f4f4f2; font: 15px/1.6 -apple-system, "Segoe UI", system-ui, sans-serif; color: #1b1b1b; }
  main { max-width: 760px; margin: 24px auto; background: #fff; padding: 56px 64px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.12); }
  @media (max-width: 640px) { main { margin: 0; padding: 24px 20px; box-shadow: none; } }
  h1, h2, h3 { line-height: 1.25; } p:empty { min-height: 1em; } table { border-collapse: collapse; } table { margin: 1em 0; } td, th { border: 1px solid #ccc; padding: 4px 8px; vertical-align: top; text-align: left; }
  td > p, th > p { margin: 0; } th { background: #f6f6f4; }
  img { max-width: 100%; height: auto; }
`;

/**
 * A Word document as a page. mammoth turns it into plain HTML; it is shown in a sandboxed frame
 * with no scripts, so nothing in the document can run or reach the app.
 */
export default function DocxView({ data }: { data: ArrayBuffer }) {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    mammoth.convertToHtml({ arrayBuffer: data.slice(0) }).then(
      (r) => !off && setHtml(r.value),
      (e: Error) => !off && setError(e.message),
    );
    return () => {
      off = true;
    };
  }, [data]);
  if (error) return <p className="p-6 text-sm text-danger-text">Couldn't open the document: {error}</p>;
  if (html === null) return null;
  // Links can't navigate the frame away (target=_blank, and the sandbox allows no popups).
  return <iframe title="Document" sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><base target="_blank"><style>${PAGE_CSS}</style><main>${html}</main>`} className="block size-full border-0 bg-[#f4f4f2]" />;
}
