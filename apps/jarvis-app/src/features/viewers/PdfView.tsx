import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Minus, MoveHorizontal, Plus } from "lucide-react";
import { cx } from "../../shared/lib/cx";
import "./pdf.css";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MIN = 0.25;
const MAX = 4;
const STEP = 1.2;
/** Padding of the page column on each side, in CSS px. */
const GUTTER = 16;
const clamp = (s: number) => Math.min(MAX, Math.max(MIN, s));

/** One page: a sharp canvas and selectable text over it, drawn when it scrolls near the view. */
function Page({ doc, n, scale, base }: { doc: pdfjs.PDFDocumentProxy; n: number; scale: number; base: { w: number; h: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<pdfjs.PDFPageProxy | null>(null);
  const [near, setNear] = useState(n <= 2);

  useEffect(() => {
    let off = false;
    void doc.getPage(n).then((p) => !off && setPage(p));
    return () => {
      off = true;
    };
  }, [doc, n]);

  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    const c = canvas.current;
    const t = text.current;
    if (!near || !page || !c || !t) return;
    const ratio = window.devicePixelRatio || 1;
    const view = page.getViewport({ scale });
    const pixels = page.getViewport({ scale: scale * ratio });
    c.width = Math.floor(pixels.width);
    c.height = Math.floor(pixels.height);
    const task = page.render({ canvas: c, viewport: pixels });
    task.promise.catch(() => undefined);
    t.replaceChildren();
    const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: t, viewport: view });
    layer.render().catch(() => undefined);
    return () => {
      task.cancel();
      layer.cancel();
    };
  }, [page, scale, near]);

  const v = page?.getViewport({ scale });
  const w = v?.width ?? base.w * scale;
  const h = v?.height ?? base.h * scale;
  return (
    <div
      ref={box}
      data-page={n}
      className="pdf-page relative shrink-0 bg-white shadow-float"
      style={{ width: w, height: h, ["--total-scale-factor" as string]: scale, ["--scale-round-x" as string]: "1px", ["--scale-round-y" as string]: "1px" }}
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block size-full" />
      <div ref={text} className="textLayer" aria-label={`Page ${n}`} />
    </div>
  );
}

/** Every page of a PDF, one under the other: fits the width at first, zooms, and its text can be selected and copied. */
export default function PdfView({ data }: { data: ArrayBuffer }) {
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [base, setBase] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** null = fit the width of the pane (and follow it as the pane resizes). */
  const [zoom, setZoom] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // pdf.js takes ownership of the buffer it is given: hand it a copy so a re-render can read again.
    const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
    task.promise.then(
      async (d) => {
        const first = (await d.getPage(1)).getViewport({ scale: 1 });
        setBase({ w: first.width, h: first.height });
        setDoc(d);
      },
      (e: Error) => setError(e.message),
    );
    return () => void task.destroy();
  }, [data]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  /** The page under the middle of the pane is the current one. */
  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.getBoundingClientRect().top + el.clientHeight / 2;
    let n = 1;
    for (const p of el.querySelectorAll<HTMLElement>("[data-page]")) {
      if (p.getBoundingClientRect().top <= mid) n = Number(p.dataset.page);
      else break;
    }
    setCurrent(n);
  }, []);

  if (error) return <p className="p-6 text-sm text-danger-text">Couldn't open the PDF: {error}</p>;
  if (!doc || !base) return null;
  const fit = width > 0 ? clamp((width - GUTTER * 2) / base.w) : 1;
  const scale = zoom ?? fit;
  const step = (dir: 1 | -1) => setZoom(clamp(dir > 0 ? scale * STEP : scale / STEP));
  const btn = "pressable inline-flex size-7 items-center justify-center rounded hover:bg-surface-2 hover:text-fg disabled:opacity-40";

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onKeyDown={(e) => {
        if (!(e.metaKey || e.ctrlKey)) return;
        if (e.key === "=" || e.key === "+") (e.preventDefault(), step(1));
        else if (e.key === "-") (e.preventDefault(), step(-1));
        else if (e.key === "0") (e.preventDefault(), setZoom(null));
      }}
    >
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-3 text-xs text-muted">
        <span className="flex-1 tabular-nums">
          Page {current} of {doc.numPages}
        </span>
        <button type="button" aria-label="Fit to width" title="Fit to width (⌘0)" aria-pressed={zoom === null} onClick={() => setZoom(null)} className={cx(btn, zoom === null && "bg-surface-2 text-fg")}>
          <MoveHorizontal className="size-3.5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Zoom out" title="Zoom out (⌘−)" disabled={scale <= MIN} onClick={() => step(-1)} className={btn}>
          <Minus className="size-3.5" aria-hidden="true" />
        </button>
        <button type="button" title="Actual size" onClick={() => setZoom(1)} className="pressable w-12 rounded py-1 text-center font-mono tabular-nums hover:bg-surface-2 hover:text-fg">
          {Math.round(scale * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in (⌘+)" disabled={scale >= MAX} onClick={() => step(1)} className={btn}>
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      {/* w-max + min-w-full: a page wider than the pane scrolls sideways from its left edge instead of being cut off. */}
      <div ref={scroller} tabIndex={0} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto bg-surface-2 outline-none">
        <div className="flex w-max min-w-full flex-col items-center gap-4" style={{ padding: GUTTER }}>
          {Array.from({ length: doc.numPages }, (_, i) => (
            <Page key={i} doc={doc} n={i + 1} scale={scale} base={base} />
          ))}
        </div>
      </div>
    </div>
  );
}
