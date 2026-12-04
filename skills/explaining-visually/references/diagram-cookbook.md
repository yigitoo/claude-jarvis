# Diagram cookbook

Part of the `explaining-visually` skill. Copy-ready Mermaid and Vega-Lite examples for explainers. Every Mermaid block here was rendered with mermaid-cli (Mermaid 12.x) and every Vega-Lite spec was compiled and rendered with `scripts/check-vega-lite.mjs` (Vega 5 / Vega-Lite 5, CSP-safe expression interpreter, the same path the Jarvis app uses). Keep syntax conservative: GitHub and other hosts may run older Mermaid versions.

## Where each format renders

| Format | GitHub Markdown | Jarvis `show_artifact` | Terminal chat |
|---|---|---|---|
| Mermaid code block | Rendered | Not rendered in `markdown` kind (shows as code). Render to SVG with mermaid-cli and embed in an `html` artifact | Shown as source |
| Vega-Lite spec | No | `chart` kind, rendered live and themed | No |
| Inline SVG | Sanitized; often stripped | `html` kind | No |
| Markdown table | Rendered | `markdown` kind, or `table` kind (sortable) | Readable as text |

Mermaid -> SVG: `npx -y @mermaid-js/mermaid-cli -i diagram.mmd -o diagram.svg -b transparent` (downloads a headless Chrome on first install). Then paste the `<svg>` into the HTML artifact body.

## Mermaid rules that prevent parse errors

- Quote any label containing parentheses, brackets, braces, `|`, `:`-heavy text or leading/trailing symbols: `A["f(x) = x^2"]`. Unquoted `A[f(x) = x^2]` is a parse error.
- Inside quoted labels, write a double quote as `#quot;`.
- Node ids are short and alphanumeric (`EQ`, `DE1`); the label carries the text.
- One statement per line; no trailing semicolons needed.
- `flowchart TD` (top-down) for prerequisite graphs and hierarchies, `flowchart LR` for processes and pipelines.
- Keep to about 15 nodes per diagram; split larger ones or use subgraphs.

### Concept map with mastery status (tutoring)

```mermaid
flowchart TD
  EQ["Accounting equation"] --> DE["Debit / credit rules"]
  DE --> JE["Journal entries"]
  JE --> TB["Trial balance"]
  AC["Accrual vs cash"] --> ADJ["Adjusting entries"]
  TB --> ADJ
  ADJ --> FS["Financial statements"]
  classDef known fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef shaky fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef unknown fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  class EQ,DE known
  class JE,TB,AC shaky
  class ADJ,FS unknown
```

Put a one-line legend under it in prose: green known, amber shaky, red not yet.

### Process / algorithm flow

```mermaid
flowchart LR
  S["Observe state s"] --> A{"Explore? (prob. epsilon)"}
  A -- yes --> R["Random action"]
  A -- no --> G["Greedy action: argmax Q(s, a)"]
  R --> E["Env returns r, s'"]
  G --> E
  E --> U["Q(s,a) += alpha * (r + gamma * max Q(s',.) - Q(s,a))"]
  U --> S
```

### Agent-environment loop (sequence)

```mermaid
sequenceDiagram
  participant Agent
  participant Env as Environment
  Env->>Agent: state s0
  loop each time step t
    Agent->>Env: action a_t ~ pi(. | s_t)
    Env-->>Agent: reward r_t+1, state s_t+1
    Note over Agent: update value or policy
  end
```

### State machine / small MDP

```mermaid
stateDiagram-v2
  direction LR
  [*] --> S0
  S0 --> S1: right / -1
  S1 --> S0: left / -1
  S1 --> S2: right / -1
  S2 --> S1: left / -1
  S2 --> Goal: right / -1
  Goal --> [*]
```

### Argument map (philosophical-dialogue)

```mermaid
flowchart TD
  P1["P1: If an act maximizes total welfare, it is right"]
  P2["P2: Pushing the man maximizes total welfare"]
  C["C: Pushing the man is right"]
  O1["Objection: P1 ignores rights and the means/side-effect distinction"]
  P1 --> C
  P2 --> C
  O1 -. attacks .-> P1
  classDef obj stroke-dasharray: 4 3
  class O1 obj
```

### Mind map (topic overview)

```mermaid
mindmap
  root((Normative ethics))
    Consequentialism
      Bentham
      Mill
      Singer
    Deontology
      Kant
      Ross
    Virtue ethics
      Aristotle
      Anscombe
      Foot
    Contractualism
      Rawls
      Scanlon
```

### Timeline

```mermaid
timeline
  title Value-based deep RL
  1992 : Watkins and Dayan, Q-learning
  2013 : DQN preprint, Atari
  2015 : DQN in Nature : Double DQN
  2017 : Rainbow
```

## Vega-Lite conventions for Jarvis charts

- `$schema`: `https://vega.github.io/schema/vega-lite/v5.json`.
- Data inline only: `"data": {"values": [...]}` or generators (`sequence`). Any `url` key is rejected by the daemon.
- Omit `width` (the app uses `"container"`); set `height` if the default is wrong.
- Omit colors, fonts and `config`: the app applies its light/dark theme. Use `color` encodings for meaning, not decoration.
- One message per chart, written in the `title`. Label axes with units.
- Validate: `node scripts/check-vega-lite.mjs spec.json` (from a directory with `vega@5 vega-lite@5 vega-interpreter` installed).

### Sorted bar chart (mock-exam results by topic)

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Adjusting entries cost the most points",
  "data": {"values": [
    {"topic": "Journal entries", "score": 85},
    {"topic": "Adjusting entries", "score": 45},
    {"topic": "Depreciation", "score": 70},
    {"topic": "Inventory (FIFO/LIFO)", "score": 60},
    {"topic": "Ratios", "score": 90}
  ]},
  "mark": "bar",
  "encoding": {
    "y": {"field": "topic", "type": "nominal", "sort": "x", "title": null},
    "x": {"field": "score", "type": "quantitative", "title": "Score (%)", "scale": {"domain": [0, 100]}}
  }
}
```

### Multi-series line (learning curves)

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Return per episode: DQN with vs without target network",
  "data": {"values": [
    {"episode": 0, "return": 20, "variant": "with target net"},
    {"episode": 100, "return": 80, "variant": "with target net"},
    {"episode": 200, "return": 160, "variant": "with target net"},
    {"episode": 300, "return": 240, "variant": "with target net"},
    {"episode": 0, "return": 20, "variant": "no target net"},
    {"episode": 100, "return": 60, "variant": "no target net"},
    {"episode": 200, "return": 40, "variant": "no target net"},
    {"episode": 300, "return": 90, "variant": "no target net"}
  ]},
  "mark": {"type": "line", "point": true},
  "encoding": {
    "x": {"field": "episode", "type": "quantitative", "title": "Episode"},
    "y": {"field": "return", "type": "quantitative", "title": "Return"},
    "color": {"field": "variant", "type": "nominal", "title": null}
  }
}
```

Illustrative numbers. For real experiments, plot several seeds with an `errorband` layer.

### Histogram

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Sample means cluster around the true mean",
  "data": {"values": [
    {"m": 4.8}, {"m": 5.1}, {"m": 5.0}, {"m": 4.6}, {"m": 5.3}, {"m": 5.2}, {"m": 4.9},
    {"m": 5.0}, {"m": 5.4}, {"m": 4.7}, {"m": 5.1}, {"m": 5.0}, {"m": 4.9}, {"m": 5.2}
  ]},
  "mark": "bar",
  "encoding": {
    "x": {"field": "m", "type": "quantitative", "bin": {"step": 0.2}, "title": "Sample mean"},
    "y": {"aggregate": "count", "type": "quantitative", "title": "Count"}
  }
}
```

### Function plot from a generator (no data file)

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "sin(x) and its degree-3 Taylor polynomial",
  "data": {"sequence": {"start": -6.3, "stop": 6.3, "step": 0.05, "as": "x"}},
  "transform": [
    {"calculate": "sin(datum.x)", "as": "sin(x)"},
    {"calculate": "datum.x - pow(datum.x, 3) / 6", "as": "Taylor, degree 3"},
    {"fold": ["sin(x)", "Taylor, degree 3"], "as": ["curve", "y"]},
    {"filter": "abs(datum.y) <= 2"}
  ],
  "mark": "line",
  "encoding": {
    "x": {"field": "x", "type": "quantitative"},
    "y": {"field": "y", "type": "quantitative", "scale": {"domain": [-2, 2]}},
    "color": {"field": "curve", "type": "nominal", "title": null}
  }
}
```

### Interactive: sliders bound to parameters

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Normal density: move the mean and the standard deviation",
  "params": [
    {"name": "mu", "value": 0, "bind": {"input": "range", "min": -3, "max": 3, "step": 0.1, "name": "mean "}},
    {"name": "sigma", "value": 1, "bind": {"input": "range", "min": 0.3, "max": 3, "step": 0.1, "name": "std dev "}}
  ],
  "data": {"sequence": {"start": -8, "stop": 8, "step": 0.05, "as": "x"}},
  "transform": [
    {"calculate": "exp(-pow(datum.x - mu, 2) / (2 * sigma * sigma)) / (sigma * sqrt(2 * PI))", "as": "density"}
  ],
  "mark": "area",
  "encoding": {
    "x": {"field": "x", "type": "quantitative"},
    "y": {"field": "density", "type": "quantitative", "scale": {"domain": [0, 1.4]}}
  }
}
```

### Scatter with a fitted line

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Least squares line: intercept 1.1, slope 1.1",
  "data": {"values": [{"x": 0, "y": 1}, {"x": 1, "y": 3}, {"x": 2, "y": 2}, {"x": 3, "y": 5}]},
  "layer": [
    {"mark": {"type": "point", "size": 80}},
    {"mark": "line", "transform": [{"regression": "y", "on": "x"}]}
  ],
  "encoding": {
    "x": {"field": "x", "type": "quantitative"},
    "y": {"field": "y", "type": "quantitative"}
  }
}
```

## Table artifacts

`show_artifact` kind `table` takes `{columns: string[], rows: (string|number|null)[][]}`; the app sorts by column and formats numbers (up to 2 decimals). Good for review schedules, comparisons, error logs:

```text
{"columns": ["Due", "Topic", "Format", "Minutes"],
 "rows": [["2026-12-05", "Deferrals", "Drill", 20],
          ["2026-12-07", "Depreciation SL vs DDB", "Drill + cards", 25],
          ["2026-12-11", "All of the above", "Mock exam", 45]]}
```

Use numbers (not strings) for numeric columns so they sort numerically.

## Inline SVG conventions (HTML artifacts)

- `viewBox` with no fixed width/height; CSS `width: 100%; height: auto`.
- `role="img"` plus a `<title>` (and `<desc>` for complex figures) for screen readers.
- Colors from CSS variables (`stroke: var(--fg)`) so dark mode works; never hardcode black on a page that may be dark.
- Text at least 12px at phone width; avoid text inside small shapes.
- System fonts only (web fonts are blocked by the artifact CSP).
