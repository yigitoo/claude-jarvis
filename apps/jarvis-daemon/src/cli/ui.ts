/**
 * Small, dependency-free terminal helpers for `jarvis setup` (and other CLI output):
 * colors that respect NO_COLOR / dumb terminals, ASCII fallbacks, boxes, word wrap,
 * elapsed time and a TTY-only spinner. Everything except the spinner is pure.
 */

export interface Style {
  /** ANSI colors (off for NO_COLOR, TERM=dumb and non-TTY output). */
  color: boolean;
  /** Unicode symbols and box lines (off when the locale is unlikely to render them). */
  unicode: boolean;
}

/** Where a spinner redraws itself: a real terminal. null means plain lines only. */
export interface LiveOutput {
  write(chunk: string): unknown;
  /** Terminal width; spinner lines are cut to fit so redraws stay on one row. */
  columns?: number;
}

const ANSI = {
  bold: [1, 22],
  dim: [2, 22],
  green: [32, 39],
  yellow: [33, 39],
  red: [31, 39],
  cyan: [36, 39],
  /** Jarvis signal colour (256-colour orange), for the logo's dot and accents. */
  ember: ["38;5;208", 39],
} as const;
export type Tone = keyof typeof ANSI;

export function paint(style: Style, tone: Tone, s: string): string {
  if (!style.color || s === "") return s;
  const [a, b] = ANSI[tone];
  return `\u001b[${a}m${s}\u001b[${b}m`;
}

export interface Glyphs {
  ok: string;
  warn: string;
  fail: string;
  skip: string;
  dot: string;
  arrow: string;
  sep: string;
  box: { tl: string; tr: string; bl: string; br: string; h: string; v: string };
  frames: readonly string[];
}

const UNICODE: Glyphs = {
  ok: "✓",
  warn: "!",
  fail: "✗",
  skip: "○",
  dot: "·",
  arrow: "→",
  sep: "·",
  box: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
  frames: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"],
};
const ASCII: Glyphs = {
  ok: "ok",
  warn: "!!",
  fail: "xx",
  skip: "--",
  dot: "-",
  arrow: "->",
  sep: "-",
  box: { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" },
  frames: ["|", "/", "-", "\\"],
};

export const glyphs = (style: Style): Glyphs => (style.unicode ? UNICODE : ASCII);

/** Colored status marker: ✓ / ! / ✗ / ○ (ok / !! / xx / -- without Unicode). */
export function mark(style: Style, kind: "ok" | "warn" | "fail" | "skip"): string {
  const g = glyphs(style);
  const tone: Record<typeof kind, Tone> = { ok: "green", warn: "yellow", fail: "red", skip: "dim" };
  return paint(style, tone[kind], g[kind]);
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\u001b\[[0-9;]*m/g;
export const stripAnsi = (s: string): string => s.replace(ANSI_RE, "");

/** Columns a string takes: ANSI codes are free, every code point counts as one. */
export const visibleWidth = (s: string): number => [...stripAnsi(s)].length;

/** Word wrap to `width` columns (plain text; long words are hard-broken). `indent` prefixes continuation lines. */
export function wrap(text: string, width: number, indent = ""): string[] {
  const len = (s: string): number => [...s].length;
  if (len(text) <= width) return [text];
  const lead = text.match(/^ */)![0];
  const out: string[] = [];
  let prefix = lead;
  let cur = lead;
  for (let w of text.slice(lead.length).split(/ +/)) {
    if (!w) continue;
    const sep = cur === prefix ? "" : " ";
    if (len(cur) + len(sep) + len(w) <= width) {
      cur += sep + w;
      continue;
    }
    if (cur !== prefix) out.push(cur);
    prefix = indent;
    cur = indent;
    const avail = Math.max(1, width - len(prefix));
    while (len(w) > avail) {
      const cps = [...w];
      out.push(prefix + cps.slice(0, avail).join(""));
      w = cps.slice(avail).join("");
    }
    cur = prefix + w;
  }
  if (cur !== prefix || out.length === 0) out.push(cur);
  return out;
}

/**
 * A rounded box around `lines` (ASCII `+-|` without Unicode). Lines wider than `maxWidth`
 * are wrapped; lines may carry ANSI colors.
 */
export function box(style: Style, lines: readonly string[], maxWidth = 76): string[] {
  const g = glyphs(style).box;
  const inner = Math.max(10, maxWidth - 4);
  const body: string[] = [];
  for (const l of lines) {
    if (visibleWidth(l) <= inner) body.push(l);
    else {
      // Wrapping drops color; keep the line's leading indent for continuation lines.
      const plain = stripAnsi(l);
      const lead = plain.match(/^ */)![0];
      body.push(...wrap(plain, inner, lead + "  "));
    }
  }
  const width = Math.max(...body.map(visibleWidth), 0);
  const edge = (s: string): string => paint(style, "dim", s);
  return [
    edge(g.tl + g.h.repeat(width + 2) + g.tr),
    ...body.map((l) => `${edge(g.v)} ${l}${" ".repeat(width - visibleWidth(l))} ${edge(g.v)}`),
    edge(g.bl + g.h.repeat(width + 2) + g.br),
  ];
}

/** `Step 3 of 9 · Workspaces`, with the counter dimmed. */
export function stepHeader(style: Style, index: number, total: number, title: string): string {
  return `${paint(style, "dim", `Step ${index} of ${total} ${glyphs(style).sep}`)} ${paint(style, "bold", title)}`;
}

/** 0.4s, 12s, 1m 05s, 1h 02m. */
export function formatElapsed(ms: number): string {
  if (ms < 0) ms = 0;
  if (ms < 10_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** Two aligned columns: `cmd   what it does`. */
export function columns(rows: ReadonlyArray<readonly [string, string]>, gap = 3): string[] {
  const w = Math.max(0, ...rows.map(([a]) => visibleWidth(a)));
  return rows.map(([a, b]) => (b ? `${a}${" ".repeat(w - visibleWidth(a) + gap)}${b}` : a));
}

// ---------- spinner ----------

export interface Spinner {
  /** Change the label (TTY only; plain output ignores it to avoid noise). */
  update(label: string): void;
  /** Print a line above the spinner without breaking it. */
  log(line: string): void;
  /** Stop and print `line` in place of the spinner. */
  stop(line?: string): void;
  elapsedMs(): number;
}

export interface SpinnerOptions {
  label: string;
  style: Style;
  /** The terminal; null prints `start` (if given) as a plain line and animates nothing. */
  live: LiveOutput | null;
  out: (line: string) => void;
  indent?: string;
  now?: () => number;
  intervalMs?: number;
  /** Plain-output line printed at start (non-TTY), e.g. "  · Downloading...". */
  start?: string;
}

export function startSpinner(o: SpinnerOptions): Spinner {
  const now = o.now ?? Date.now;
  const t0 = now();
  const indent = o.indent ?? "  ";
  const frames = glyphs(o.style).frames;
  let label = o.label;
  let i = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const live = o.live;
  const draw = (): void => {
    if (!live) return;
    const frame = paint(o.style, "cyan", frames[i++ % frames.length]!);
    const time = formatElapsed(now() - t0);
    let text = label;
    const room = live.columns ? live.columns - 1 - indent.length - 2 - (time.length + 1) : Infinity;
    const more = o.style.unicode ? "…" : "...";
    if (visibleWidth(text) > room) text = [...stripAnsi(text)].slice(0, Math.max(0, room - more.length)).join("") + more;
    live.write(`\r\u001b[2K${indent}${frame} ${text} ${paint(o.style, "dim", time)}`);
  };
  const clear = (): void => {
    if (live) live.write("\r\u001b[2K");
  };
  if (live) {
    draw();
    timer = setInterval(draw, o.intervalMs ?? 80);
  } else if (o.start) o.out(o.start);
  return {
    update(l) {
      label = l;
    },
    log(line) {
      clear();
      o.out(line);
      draw();
    },
    stop(line) {
      if (timer) clearInterval(timer);
      timer = null;
      clear();
      if (line !== undefined) o.out(line);
    },
    elapsedMs: () => now() - t0,
  };
}
