---
name: explaining-visually
description: Use when an idea would be clearer seen than read - "show me", "draw", "visualize", "diagram", "chart", "plot", "make an explainer", "goster", "ciz", "gorsellestir" - when explaining a structure, process, state machine, distribution, function, comparison or parameter dependence; when a tutoring explanation is not landing in words; or when output should appear on the user's phone or Mac through Jarvis show_artifact (markdown, table, chart, html).
---

# Explaining Visually

## Overview

A visual is an argument with a single point. The right representation makes the point obvious at a glance; the wrong one (a pretty chart of the wrong thing, a diagram with 40 boxes) adds load and teaches nothing.

**Core principle:** pick the representation from the shape of the idea, show one point per view, and render it before anyone sees it.

## When to use

- The idea has a shape: a hierarchy or dependency graph, a sequence of steps, a cycle, states and transitions, a quantity over time, a distribution, a comparison across items, a function of a parameter.
- A learner is stuck after a verbal explanation (`tutoring` step 7 calls this skill).
- The user asks for a diagram, chart, explainer, interactive demo, or "put it on my screen".
- Results that are tabular or numeric in a Jarvis task: they go to an artifact, not a wall of text.

**Do not use** when the idea is a single fact or a short definition (text is faster), when the user is on voice only with no screen (describe in words and offer the visual), or for production UI design (use `ui-taste`) or analysis of a dataset (use `data-analysis`, which then uses this skill for its charts).

## The Iron Law

```
ONE POINT PER VISUAL. NOTHING IS SHOWN UNTIL IT HAS RENDERED.
```

- Write the point as a sentence before building anything; it becomes the title.
- "Rendered" means you ran the renderer or checker and saw it succeed: `mmdc` for Mermaid, `scripts/check-vega-lite.mjs` for charts, `scripts/check-html-artifact.mjs --render` for HTML, `scripts/tex2mathml.mjs` for LaTeX. A spec that "looks right" is not rendered.

## The process

Create a todo per step for anything beyond a single small diagram.

### 1. State the point and the audience

- One sentence: "When prices rise, FIFO reports the lowest cost of goods sold." "Q-learning bootstraps from the best next action, SARSA from the action actually taken."
- Who is looking, on what: a learner on a phone (narrow, touch), a Mac panel, a GitHub README, a terminal.
- What they already know (from the `tutoring` diagnosis or the conversation). A visual for a novice shows fewer things, labeled more.

### 2. Choose the representation

| The idea is... | Use | Not |
|---|---|---|
| Dependencies, prerequisites, hierarchy | Directed graph (Mermaid `flowchart TD`) | Bulleted list nested 4 deep |
| A process or algorithm | Flowchart LR, or a numbered stepper | Paragraphs |
| Interaction over time between parties | Sequence diagram | Flowchart with time implied |
| States and transitions (MDPs, protocols, lifecycles) | State diagram | Prose |
| Change of a quantity over time / iterations | Line chart | Table of 50 numbers |
| Comparison across categories | Sorted bar chart, or a table if exact values matter | Pie chart with 8 slices |
| A distribution | Histogram / density | Mean alone |
| Relationship between two quantities | Scatter (+ fitted line) | Two separate bar charts |
| How an output depends on a parameter | Interactive widget: slider -> live plot (Vega-Lite params or HTML) | Many static charts |
| A mechanism unfolding step by step | Animation or stepper (HTML, "Next" button) | One dense frame |
| Exact values to look up or compare across several attributes | Table | Chart |
| An abstract idea with no natural geometry | Analogy + a concrete worked instance, maybe a small diagram of the mapping | A decorative diagram |
| Argument structure | Argument map (premises -> conclusion, objections dashed) | Essay |

Analogies: name where the analogy breaks ("an eigenvector is like an axis the matrix only stretches - but the 'stretch' can be negative or zero"). An analogy without its limits plants a misconception.

### 3. Sketch in text first

Before any code, write the skeleton in 3-6 lines: nodes and edges, axes and encodings, or the steps of the stepper. Check it against the point from step 1. Cut everything that does not serve the point.

### 4. Build with the conventions

Pick the format by where it will be shown:

| Destination | Format |
|---|---|
| Jarvis app, chart | `show_artifact` kind `chart` (Vega-Lite v5, inline data) |
| Jarvis app, table or plan | kind `table` |
| Jarvis app, text card with a table | kind `markdown` (no images, no math, no Mermaid rendering) |
| Jarvis app, diagram, equation-heavy explainer, interactive widget | kind `html` (inline SVG, pre-rendered Mermaid SVG, MathML from `tex2mathml.mjs`, inline JS) |
| GitHub / docs Markdown | Mermaid code block; `$...$` math |
| Terminal chat | Mermaid source or ASCII sketch plus an offer to render; keep it small |

Copy-ready, tested examples for every common case: `references/diagram-cookbook.md`. The full artifact contract and sandbox limits: `references/jarvis-artifacts.md`. A tested interactive HTML starting point (slider, live SVG plot, MathML, progressive disclosure, dark mode, phone width): `templates/explainer.html`.

Design rules that matter most:
- Title = the point, as a sentence. Axis titles with units. Direct labels beat legends when there are 2-4 series.
- Color encodes meaning (status, category), never decoration. In Jarvis charts, omit colors and `config`; the app themes them for light and dark.
- At most ~15 nodes per diagram, ~6 series per chart, ~7 columns per table on a phone.
- Accessible: text at least 12px at phone width, contrast in both themes, `role="img"` + `<title>` on SVG, information not carried by color alone.

### 5. Progressive disclosure

Show the overview first, then let the viewer open details:
- **Overview -> detail:** the concept map with 6 nodes first; each node expands (HTML `<details>`, or a second artifact) to its own diagram.
- **Stepper:** for mechanisms (a Bellman backup sweeping a grid, a journal entry posting to T-accounts), show step 1, then a "Next" button; each step changes one thing and says what changed.
- **Same card, new version:** in Jarvis, update one artifact with its `id` as the explanation advances, instead of creating a new artifact per step.
- **Question before reveal (with `tutoring`):** show the setup, ask the learner to predict, then reveal. Prediction before the reveal is what makes a visual teach.

### 6. Render and check (the Iron Law)

| Format | Check |
|---|---|
| Mermaid | `npx -y @mermaid-js/mermaid-cli -i d.mmd -o d.svg` exits 0 |
| Vega-Lite | `node scripts/check-vega-lite.mjs spec.json` (compiles, runs with the CSP-safe interpreter, renders SVG, rejects `url`) |
| HTML artifact | `node scripts/check-html-artifact.mjs page.html --render` (static lint + headless Chrome in the same sandbox and CSP; catches storage, network, popups, console errors, horizontal overflow at 390px) |
| LaTeX | `node scripts/tex2mathml.mjs --html page.html > out.html` exits 0 |
| Numbers in the visual | `math-reasoning` check on every computed value shown |

Then look at it: export the SVG (`--svg out-dir`) or a screenshot and read it as the learner would. Does the point jump out in 5 seconds? Does it work in dark mode and at phone width?

### 7. Publish

- Jarvis: `show_artifact` with the point as `title`; `placement: "focus"` only when the user asked to see it now. Mention it in one sentence in the reply.
- Elsewhere: Markdown with Mermaid, an HTML file, or the host's artifact feature.
- Keep the source (spec, `.mmd`, HTML) next to the output if it is part of a project, so it can be updated.

### 8. Check understanding

A visual is not proof the viewer understood it. When teaching, follow with one retrieval question that requires reading the visual ("Which node would you study next, and why?"). Hand back to `tutoring` step 6.

## Worked example

Learner: "I don't get the difference between FIFO and LIFO."

<Bad>
A 3D pie chart of "inventory methods" with five colored slices (FIFO, LIFO, weighted average, specific identification, other), a legend, no numbers, titled "Inventory Methods".

No point, wrong chart type (parts of a whole is not the idea), no data from the learner's problem, nothing to read off.
</Bad>

<Good>
Point: "When purchase prices rise, FIFO sends the old cheap units to COGS, so COGS is lower and ending inventory higher than under LIFO."

Representation: two stacked bars (FIFO, LIFO), each split into COGS and ending inventory, same total height (goods available 4,900), data from the learner's exercise (`tutoring/references/accounting.md`: FIFO COGS 2,800 / EI 2,100; LIFO COGS 3,300 / EI 1,600). Title is the point. Then the question: "If prices were falling, which bar would have the taller COGS segment?"

```text
show_artifact({"title": "Rising prices: FIFO COGS 2,800 vs LIFO 3,300 (same 4,900 available)",
  "kind": "chart",
  "content": {"$schema": "https://vega.github.io/schema/vega-lite/v5.json",
    "data": {"values": [
      {"method": "FIFO", "part": "COGS", "amount": 2800}, {"method": "FIFO", "part": "Ending inventory", "amount": 2100},
      {"method": "LIFO", "part": "COGS", "amount": 3300}, {"method": "LIFO", "part": "Ending inventory", "amount": 1600}]},
    "mark": "bar",
    "encoding": {"x": {"field": "method", "type": "nominal", "title": null},
                 "y": {"field": "amount", "type": "quantitative", "title": "Cost"},
                 "color": {"field": "part", "type": "nominal", "title": null}}}})
```
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The spec is simple, it will render" | Mermaid fails on one unquoted parenthesis; Vega-Lite fails on one wrong field name. Run the checker; it takes seconds. |
| "More detail makes it more complete" | Every extra element competes with the point. Complete belongs in a reference table, not the explainer. |
| "I'll load the library from a CDN" | The artifact sandbox blocks all network. Inline it or pre-render it. |
| "A pie chart is fine here" | Pie charts only work for 2-3 parts of a whole. Use a sorted bar. |
| "Colors make it look nicer" | Color is a channel for meaning. Decorative color hides the meaningful kind. |
| "The visual explains itself, no need to ask a question" | Looking is passive. A prediction or a question makes it a learning event. |
| "Markdown artifact is simpler, I'll put the math and Mermaid there" | Neither renders in markdown artifacts. Use html with MathML and SVG. |
| "Dark mode is an edge case" | Many users run dark mode; a hardcoded black stroke disappears. Use CSS variables. |

## Red flags - STOP

- You cannot say the visual's point in one sentence.
- The title is a topic ("Inventory methods") rather than a claim.
- More than ~15 nodes or ~6 series in one view.
- A chart spec contains `url`, an HTML artifact contains `<script src`, `fetch(`, `localStorage`, `@font-face` or a CDN link.
- You are about to publish without running the renderer/checker.
- Numbers in the visual were not checked with `math-reasoning`.
- You put LaTeX or Mermaid inside a `markdown` artifact expecting it to render.
- You created a new artifact for each step of one explanation instead of updating by `id`.

## Quick reference

| Step | Output |
|---|---|
| 1 Point | One sentence = title; audience and device |
| 2 Choose | Representation from the table |
| 3 Sketch | 3-6 line text skeleton |
| 4 Build | Format by destination; cookbook + template |
| 5 Disclose | Overview -> detail, stepper, update by id, predict -> reveal |
| 6 Render | Checker scripts + look at it in both themes, phone width |
| 7 Publish | `show_artifact` (or file / Markdown) + one-line mention |
| 8 Check | One question that requires reading the visual |

## Integration

- **Called by:** `tutoring` (concept maps, worked-example visuals, progress charts, review plans), `math-reasoning` (graphs, rendered equations), `philosophical-dialogue` (argument maps, position maps), `data-analysis` and `ml-research` (charts of results), `reading-papers` (figure re-creations).
- **Related:** `ui-taste` for product UI and styling decisions beyond explainers.
- **Jarvis:** `show_artifact` MCP tool; contract in `references/jarvis-artifacts.md` (mirrors `packages/protocol/src/index.ts`).
- **References:** `references/diagram-cookbook.md` (tested Mermaid and Vega-Lite), `references/jarvis-artifacts.md` (kinds, sandbox, math, diagrams, example calls).
- **Templates:** `templates/explainer.html` (tested interactive explainer; passes `check-html-artifact.mjs --render`).
- **Scripts** (run with `node`; dependencies resolve from the current directory, install them in a scratch dir): `scripts/check-vega-lite.mjs` (`npm i vega@5 vega-lite@5 vega-interpreter`), `scripts/check-html-artifact.mjs` (static lint needs nothing; `--render` needs `puppeteer`), `scripts/tex2mathml.mjs` (`npm i katex`).
