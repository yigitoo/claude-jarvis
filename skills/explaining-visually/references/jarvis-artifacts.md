# Jarvis artifacts: the show_artifact contract

Part of the `explaining-visually` skill. How an explainer reaches the user's phone and Mac live. Source of truth: `packages/protocol/src/index.ts` (`ArtifactKindSchema`, `ArtifactSchema`, `ArtifactContentSchema`) and the daemon's MCP tool in `apps/jarvis-daemon/src/mcp/jarvis-tools.ts`. If this file and the protocol disagree, the protocol wins.

## The tool

`show_artifact` (served by `jarvis mcp`, available inside Jarvis tasks):

| Argument | Type | Notes |
|---|---|---|
| `title` | string, max 200 chars | Shown as the artifact heading; make it the point, not the topic ("FIFO gives the lowest COGS when prices rise") |
| `kind` | `"markdown"` / `"table"` / `"chart"` / `"html"` | See below |
| `content` | string or object | Per kind; JSON may also be sent as a string |
| `placement` | `"panel"` (default) or `"focus"` | `focus` brings it to the front on every open device now: use it when the user asked to see something, not for side material |
| `id` | artifact id, optional | Pass the id returned earlier to update in place (new version, same card). Use this for step-by-step explainers instead of creating ten artifacts |

Returns `{ id, version, kind, title }`. Every open app re-renders on the `artifact.updated` event. Content is capped at 2 MiB.

## Kinds and their limits

| Kind | Content | Rendering | Limits that bite |
|---|---|---|---|
| `markdown` | Markdown string | GFM via `marked`, sanitized with DOMPurify | No images (`img` forbidden), no inline `style`, no forms, no SVG, no math rendering, no Mermaid rendering. Tables, lists, code blocks, links work; `[[slug]]` wikilinks become in-app brain links (e.g. to the learner page) |
| `table` | `{columns: string[], rows: (string\|number\|null)[][]}` | Sortable table, numbers formatted to at most 2 decimals | Rectangular rows; numbers as numbers |
| `chart` | Vega-Lite v5 spec object | `vega-embed`, SVG renderer, CSP-safe expression interpreter, app theme applied, `width: "container"` by default | No `url` anywhere in the spec (daemon rejects it, app loader refuses it). Inline `values` or `sequence` generators only |
| `html` | Complete self-contained HTML string | Served from `GET /v1/artifacts/:id/view` and shown in `<iframe sandbox="allow-scripts">` with CSP `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'` | See the sandbox list below |

## The html sandbox: what works and what silently fails

Works: inline `<style>` and `<script>`, inline event handlers, inline SVG, `data:` images, canvas, MathML, CSS animations, `requestAnimationFrame`, `<details>`, range inputs and buttons with JS handlers.

Fails (and how to avoid it):

| Fails | Because | Instead |
|---|---|---|
| `fetch`, XHR, WebSocket | `connect-src` falls back to `'none'` | Inline the data as a JS constant |
| `<script src>`, CDN libraries (Mermaid, KaTeX, D3, Chart.js from a CDN) | `script-src` allows inline only | Inline small code; pre-render Mermaid to SVG and LaTeX to MathML at build time |
| Web fonts, `@font-face`, Google Fonts | no `font-src` | System font stack |
| `localStorage`, `sessionStorage`, cookies, IndexedDB | opaque origin (no `allow-same-origin`): access throws `SecurityError` | Keep state in variables |
| `alert`, `confirm`, `prompt` | no `allow-modals` | Render messages in the page |
| `window.open`, `target="_blank"` links | no `allow-popups` | Show URLs as text |
| Form submission | no `allow-forms` | Handle `input`/`click` events in JS |
| Remote images | `img-src data:` only | Inline SVG or base64 `data:` URLs (watch the 2 MiB cap) |

The iframe background is white by default and `prefers-color-scheme` follows the device's OS setting: set your own `background` and `color` and provide a dark palette.

Check before publishing:

```text
node scripts/check-html-artifact.mjs page.html            # static lint, no dependencies
node scripts/check-html-artifact.mjs page.html --render   # also runs it in headless Chrome in the same sandbox + CSP
```

## Math in artifacts

`markdown` artifacts do not render LaTeX. For equations:
1. Write the explainer as HTML with `\( inline \)` and `\[ display \]` LaTeX.
2. `node scripts/tex2mathml.mjs --html page.html > page.final.html` (KaTeX, MathML output; dollar signs are left alone).
3. Browsers render MathML natively; no fonts or CSS needed. The script exits non-zero on a LaTeX error.

## Diagrams in artifacts

Mermaid is not rendered inside artifacts. Render it to SVG first (`npx -y @mermaid-js/mermaid-cli -i d.mmd -o d.svg -b transparent`), then inline the `<svg>` in an `html` artifact. Mermaid SVG output carries its own `<style>` (allowed). For simple diagrams, hand-written SVG is smaller and themeable with CSS variables.

## Example calls

Markdown summary card:

```text
show_artifact({
  "title": "Adjusting entries: the 4 types on one card",
  "kind": "markdown",
  "content": "| Type | Cash first? | Example | Entry at period end |\n|---|---|---|---|\n| Prepaid expense | yes | rent paid in advance | Dr Rent expense / Cr Prepaid rent |\n| Unearned revenue | yes | customer advance | Dr Unearned revenue / Cr Revenue |\n| Accrued expense | no | wages earned, unpaid | Dr Wages expense / Cr Wages payable |\n| Accrued revenue | no | work done, unbilled | Dr Accounts receivable / Cr Revenue |"
})
```

Chart, then an in-place update as the learner progresses:

```text
show_artifact({"title": "Mock exam: adjusting entries cost the most points", "kind": "chart", "content": { ...Vega-Lite spec... }})
  -> {"id": "art_123", "version": 1, ...}
show_artifact({"id": "art_123", "title": "Second mock: adjusting entries up from 45% to 80%", "kind": "chart", "content": { ...updated spec... }})
```

Interactive explainer with focus (the user asked "show me"):

```text
show_artifact({"title": "Taylor polynomials of sin(x)", "kind": "html", "placement": "focus", "content": "<!doctype html>..."})
```

In the task's final message, say what is on screen in one sentence ("I put an interactive Taylor-series plot on your screen; drag the degree slider"). For `source: voice`, never read a table or code aloud; point to the artifact.

## Outside Jarvis

Same content, different delivery: write the HTML to a file the user can open, put Mermaid in a Markdown file (renders on GitHub), or use the host's own artifact or canvas feature. Keep the sandbox rules anyway; they make the explainer portable and offline-safe.
