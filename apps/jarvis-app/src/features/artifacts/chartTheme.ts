import type { Config } from "vega-lite";

/**
 * Vega-Lite config built from the app's design tokens, so charts match light/dark and
 * the type scale. Tokens use light-dark() + oklch(), which Vega's color math (d3-color)
 * can't parse: resolve them through the DOM (theme) and a canvas pixel (to rgb).
 */
const SERIES_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5", "--chart-6"] as const;

let probe: CanvasRenderingContext2D | null = null;

function computedColor(cssVar: string): string {
  const el = document.createElement("span");
  el.style.color = `var(${cssVar})`;
  document.body.appendChild(el);
  const value = getComputedStyle(el).color;
  el.remove();
  return value;
}

export function resolveCssColor(cssVar: string): string {
  const raw = computedColor(cssVar);
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe || !raw) return raw || "currentColor";
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = raw;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 255] = probe.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}

export function chartConfig(): Config {
  const c = (v: string) => resolveCssColor(v);
  const font = getComputedStyle(document.body).fontFamily;
  const fg = c("--fg");
  const muted = c("--fg-muted");
  const grid = c("--border");
  const axis: Config["axis"] = { domainColor: grid, gridColor: grid, tickColor: grid, labelColor: muted, titleColor: muted, labelFontSize: 12, titleFontSize: 12, titleFontWeight: 500 };
  return {
    background: "transparent",
    font,
    padding: 8,
    view: { stroke: "transparent" },
    title: { color: fg, fontSize: 15, fontWeight: 600, anchor: "start" },
    axis,
    axisX: { grid: false, labelAngle: 0 },
    axisY: { domain: false, ticks: false },
    legend: { orient: "top", direction: "horizontal", labelColor: muted, titleColor: muted, labelFontSize: 12, titleFontSize: 12 },
    range: { category: SERIES_TOKENS.map(c) },
    mark: { color: c("--chart-1") },
    bar: { cornerRadiusEnd: 2 },
    line: { strokeWidth: 2 },
    point: { filled: true, size: 36 },
  };
}
