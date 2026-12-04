# Vega-Lite Chart Templates (for `show_artifact` kind `chart`)

Jarvis renders Vega-Lite **v5** specs with vega-embed; data must be inlined in `data.values` (no remote URLs - the app blocks network). Every template below was validated against the official v5 JSON schema (`https://vega.github.io/schema/vega-lite/v5.json`, with `jsonschema`) and rendered to SVG with `vl-convert` (Vega-Lite 5.20) on 2026-12-04. A deliberately broken spec (`"type": "categorical"`) failed validation, so the check is real.

Call shape:

```json
{"title": "Conversion by variant", "kind": "chart", "content": { ...vega-lite spec... }, "placement": "focus"}
```

Pass the returned `id` back to update the same chart (new version) as numbers change.

## Rules

- Title states the finding, not the variables ("B converts 1.3 pts higher; CI includes 0").
- Axis titles with units; percent axes with `"axis": {"format": "%"}`.
- Bars start at zero (Vega-Lite default - do not override `scale.zero` for bars).
- Show uncertainty: error bars or bands with the interval defined in the title or a subtitle.
- Inline data only: aggregate first (in pandas/DuckDB) when rows > ~5,000 to keep the artifact small.
- Color only when it encodes a variable; <= 6 categories; consistent colors for the same category across charts.
- No dual axes, no 3D, no pie beyond 3 slices.

Validate locally before sending:

```python
import json, urllib.request, jsonschema
schema = json.load(urllib.request.urlopen("https://vega.github.io/schema/vega-lite/v5.json"))
jsonschema.validate(spec, schema)          # raises ValidationError with the offending path
```

## 1. Group estimates with 95% CI (bar + error bar)

Precompute rate, lo, hi (values below: Wilson 95% intervals from `statsmodels.stats.proportion.proportion_confint(..., method="wilson")` on the test dataset).

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Conversion rate by variant (95% CI)",
  "data": {"values": [
    {"variant": "A", "rate": 0.1004, "lo": 0.0893, "hi": 0.1127},
    {"variant": "B", "rate": 0.1138, "lo": 0.1018, "hi": 0.1269}]},
  "encoding": {"x": {"field": "variant", "type": "nominal", "title": null}},
  "layer": [
    {"mark": {"type": "bar", "width": 40},
     "encoding": {"y": {"field": "rate", "type": "quantitative", "title": "Conversion rate", "axis": {"format": "%"}}}},
    {"mark": {"type": "errorbar", "ticks": true},
     "encoding": {"y": {"field": "lo", "type": "quantitative"}, "y2": {"field": "hi"}}}
  ]
}
```

For many groups, prefer points (`"mark": "point"`) + error bars, sorted by estimate (`"sort": "-y"` on x).

## 2. Curves across seeds (line + CI band) - training runs

Raw rows `{step, seed, ret}`; Vega-Lite computes the mean and a bootstrapped 95% CI of the mean per x.

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Episode return across 5 seeds (mean, 95% CI band)",
  "width": 480,
  "data": {"values": [{"step": 0, "seed": 1, "ret": 21}, {"step": 0, "seed": 2, "ret": 23}]},
  "encoding": {"x": {"field": "step", "type": "quantitative", "title": "Environment steps"}},
  "layer": [
    {"mark": {"type": "errorband", "extent": "ci"},
     "encoding": {"y": {"field": "ret", "type": "quantitative", "title": "Return"}}},
    {"mark": "line",
     "encoding": {"y": {"aggregate": "mean", "field": "ret", "type": "quantitative"}}}
  ]
}
```

To also show individual seeds: add a layer `{"mark": {"type": "line", "opacity": 0.25}, "encoding": {"y": {"field": "ret", "type": "quantitative"}, "detail": {"field": "seed"}}}`. Bin steps first (e.g. every 5k steps) so seeds share x values.

## 3. Distribution (histogram)

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Revenue per user",
  "data": {"values": [{"revenue": 5}, {"revenue": 12}, {"revenue": 19}, {"revenue": 300}]},
  "mark": "bar",
  "encoding": {
    "x": {"bin": {"maxbins": 30}, "field": "revenue", "type": "quantitative", "title": "Revenue (USD)"},
    "y": {"aggregate": "count", "type": "quantitative", "title": "Users"}
  }
}
```

Heavy tails: histogram of `log10(revenue)` computed upstream, or an ECDF via a `window` transform (`cume_dist`).

Comparing distributions of several groups: `"mark": "boxplot"` with `x` = group (nominal), `y` = value.

## 4. Relationship (scatter)

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
  "title": "Sessions vs revenue (log scale)",
  "data": {"values": [{"sessions": 3, "revenue": 12.5, "country": "TR"},
                      {"sessions": 7, "revenue": 30.1, "country": "US"}]},
  "mark": {"type": "point", "opacity": 0.5},
  "encoding": {
    "x": {"field": "sessions", "type": "quantitative"},
    "y": {"field": "revenue", "type": "quantitative", "scale": {"type": "log"}},
    "color": {"field": "country", "type": "nominal"},
    "tooltip": [{"field": "sessions"}, {"field": "revenue"}, {"field": "country"}]
  }
}
```

Add a trend line with a layer using `"transform": [{"regression": "revenue", "on": "sessions"}]` and `"mark": "line"`.

## 5. Generating specs from Python

```python
import json
rows = summary.to_dict(orient="records")           # pandas -> list of dicts (inline data)
spec = {"$schema": "https://vega.github.io/schema/vega-lite/v5.json", "title": "...",
        "data": {"values": rows}, "mark": "bar",
        "encoding": {"x": {"field": "variant", "type": "nominal"},
                     "y": {"field": "conv_rate", "type": "quantitative", "axis": {"format": "%"}}}}
json.dumps(spec)                                   # content for show_artifact
```

Altair 6.x emits Vega-Lite **v6** specs by default; Jarvis expects v5. Either write the dict by hand as above or validate against the v5 schema before sending. Convert NumPy/pandas scalars and timestamps to plain Python/ISO strings (`.astype(str)` for dates) - `json.dumps` fails on `np.int64` and `Timestamp`.

## 6. Tables instead of charts

For <= ~20 numbers where exact values matter, use `show_artifact` kind `table`:

```json
{"columns": ["variant", "users", "conv_rate", "95% CI"],
 "rows": [["A", 2530, "10.0%", "8.9-11.3%"], ["B", 2470, "11.4%", "10.2-12.7%"]]}
```
