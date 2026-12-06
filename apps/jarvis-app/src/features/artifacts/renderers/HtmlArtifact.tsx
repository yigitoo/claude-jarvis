import { useEffect, useRef, useState } from "react";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useArtifactHtml, withCsp } from "../hooks/useArtifactHtml";
import { InvalidContent } from "./InvalidContent";
import type { ArtifactRendererProps } from "./types";

/**
 * Tells the page around the report how tall it is, so the frame grows to show every page and
 * the viewer scrolls once (no short frame with a second scrollbar inside it). Only a number
 * goes out; the frame still has no origin, storage or network.
 */
const REPORT_HEIGHT = `<script>(()=>{const s=()=>parent.postMessage({jarvisReportHeight:Math.ceil(Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0))},"*");addEventListener("load",s);new ResizeObserver(s).observe(document.documentElement);s();})()</script>`;

export const withReportHeight = (html: string): string => `${html}${REPORT_HEIGHT}`;

/**
 * Self-contained HTML report in an opaque-origin sandbox: scripts may run, but without
 * allow-same-origin it can't read the token, storage, or this page, and the CSP blocks network.
 */
export default function HtmlArtifact({ artifact }: ArtifactRendererProps) {
  const html = useArtifactHtml(artifact);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const h = (e.data as { jarvisReportHeight?: unknown } | null)?.jarvisReportHeight;
      if (typeof h === "number" && Number.isFinite(h) && h > 0) setHeight(Math.min(h, 200_000));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  if (html.isPending) return <Skeleton className="m-5 h-64 rounded-lg" />;
  if (html.isError) return <InvalidContent kind="HTML" detail={html.error.message} />;
  return (
    <iframe
      ref={frame}
      title={artifact.title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={withCsp(withReportHeight(html.data))}
      style={height ? { height } : undefined}
      // Light inside, matching the white canvas: a dark parent (the HUD) would otherwise make the report pick light text for a white page.
      // Fills the viewer (it is a flex column) until the report says how tall it is, then takes that height and the viewer scrolls.
      className="block min-h-[60dvh] w-full shrink-0 grow border-0 bg-white [color-scheme:light]"
    />
  );
}
