import { useEffect, useRef, useState } from "react";
import { expressionInterpreter } from "vega-interpreter";
import embed, { type VisualizationSpec } from "vega-embed";
import { useSettings } from "../../settings/store";
import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { chartConfig } from "../chartTheme";
import { InvalidContent } from "./InvalidContent";
import type { ArtifactRendererProps } from "./types";

/** Charts never fetch: data must be inlined in the spec (protocol rule). */
const offlineLoader = {
  load: () => Promise.reject(new Error("Remote data is disabled for artifacts")),
  sanitize: () => Promise.reject(new Error("Remote data is disabled for artifacts")),
  http: () => Promise.reject(new Error("Remote data is disabled for artifacts")),
  file: () => Promise.reject(new Error("Remote data is disabled for artifacts")),
};

const isSpec = (c: unknown): c is VisualizationSpec => typeof c === "object" && c !== null && !Array.isArray(c);

/** Lazy-loaded (vega is large). SVG renderer, CSP-safe expression interpreter, themed from tokens. */
export default function ChartArtifact({ content, artifact }: ArtifactRendererProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const { theme } = useSettings();
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");

  useEffect(() => {
    const el = ref.current;
    if (!el || !isSpec(content)) return;
    let finalize: (() => void) | undefined;
    let cancelled = false;
    setError(null);
    // The viewer header already shows the title; don't repeat it inside the chart.
    const { title, ...rest } = content as VisualizationSpec & { title?: unknown };
    const spec = (title === artifact.title ? rest : content) as VisualizationSpec;
    embed(el, { width: "container", ...spec } as VisualizationSpec, {
      renderer: "svg",
      actions: false,
      ast: true,
      expr: expressionInterpreter,
      loader: offlineLoader,
      config: chartConfig(),
      tooltip: true,
    })
      .then((result) => {
        if (cancelled) result.finalize();
        else finalize = () => result.finalize();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      finalize?.();
    };
  }, [content, artifact.title, theme, systemDark]);

  if (!isSpec(content)) return <InvalidContent kind="chart" />;
  if (error) return <InvalidContent kind="chart" detail={error} />;
  // Vega's "container" width reads the element's own width, so padding lives on a wrapper.
  return (
    <div className="px-4 py-4 wide:px-6">
      <div ref={ref} role="img" aria-label={artifact.title} className="w-full" />
    </div>
  );
}
