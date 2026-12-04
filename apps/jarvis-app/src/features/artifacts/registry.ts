import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { BarChart3, FileText, Globe, Table2, type LucideIcon } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import type { ArtifactRendererProps } from "./renderers/types";

export interface ArtifactKindEntry {
  label: string;
  icon: LucideIcon;
  Renderer: LazyExoticComponent<ComponentType<ArtifactRendererProps>>;
}

/**
 * One entry per artifact kind. A new kind = a renderer file + one line here; nothing else changes.
 * Every renderer is code-split; the chart one pulls in Vega only when a chart is opened.
 */
export const artifactRegistry: Record<Artifact["kind"], ArtifactKindEntry> = {
  markdown: { label: "Document", icon: FileText, Renderer: lazy(() => import("./renderers/MarkdownArtifact")) },
  table: { label: "Table", icon: Table2, Renderer: lazy(() => import("./renderers/TableArtifact")) },
  chart: { label: "Chart", icon: BarChart3, Renderer: lazy(() => import("./renderers/ChartArtifact")) },
  html: { label: "Report", icon: Globe, Renderer: lazy(() => import("./renderers/HtmlArtifact")) },
};
