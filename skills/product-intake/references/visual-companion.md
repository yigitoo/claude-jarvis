# Visual companion - showing instead of telling (optional)

Part of `product-intake` (step 3). A way to put mockups, diagrams and side-by-side options in front of the user when seeing beats reading. It is a tool, not a mode: accepting it does not send every question to the browser.

## The test, per question

Would the user understand this better by **seeing** it than reading it?

| Use visuals | Stay in text |
|---|---|
| Screen or page layouts, wireframes | Requirements and scope questions |
| Two or three visual directions side by side | Conceptual A/B/C choices described in words |
| Flows, state machines, timelines, architecture | Trade-off lists, pros/cons tables |
| Spacing, hierarchy, look-and-feel decisions | Technical decisions (API, data model) |

A question *about* a UI topic is not automatically visual. "What kind of wizard do you want?" is conceptual. "Which of these two wizard layouts feels right?" is visual.

## Offer it just in time

The first time a visual moment comes up - never upfront - send this as a message of its own, nothing else in it:

> "This might be easier if I show you. Want me to put a few mockups in front of you?"

If they decline, stay in text and do not offer again unless they raise it.

## How to show, by environment

Pick the first that is available:

1. **Jarvis task** (`jarvis-mode`): call the `show_artifact` MCP tool with `kind: "html"` (self-contained page, no network: inline CSS, no remote fonts or images) or `kind: "markdown"`. Reuse the same `id` to update it in place as the design evolves; `placement: "focus"` brings it to the front on the user's devices. Diagrams can go as `kind: "chart"` (Vega-Lite v5 with inline data) when they are data, or as inline SVG in an html artifact when they are boxes and arrows.
2. **A host artifact or canvas feature** (Claude artifacts, a design tool the session has): publish there and give the link.
3. **Local file**: write a self-contained HTML file under `.superskill/mockups/<topic>-<n>.html` (git-ignored scratch) and tell the user the absolute path to open. Ask them to reply with the letter of the option they prefer.
4. **None of the above**: a text sketch.

```
+------------------------------------------------+
|  Invoices                         [+ New]      |
|------------------------------------------------|
|  Overdue (3)   Due this week (5)   Paid        |
|  > Acme Ltd     EUR 1,200   12 days overdue [Nudge] |
|  > Bolt GmbH    EUR   450    3 days overdue [Nudge] |
+------------------------------------------------+
```

## Mockup rules

- Throwaway fidelity: grey boxes, real copy, real data shapes. Polish invites taste debates about things that are not decided yet.
- Side-by-side options are labelled A / B / C with one line under each saying what it trades off.
- Use the project's existing design tokens and components if they exist; for new visual direction, defer to `ui-taste`.
- Every screen states which states it shows (empty, loading, error, filled). The empty state is usually the one nobody drew.
- Never put secrets, real customer names or personal data in a mockup.

## After they react

Bring the choice back into the conversation as a decision with provenance: "Layout B (user), with the overdue count in the tab label (my call - it is the number you said you check first)." Then continue with the next playback chunk.

---
Idea adapted from obra/superpowers `brainstorming` visual companion (MIT); implementation is environment-specific here.
