# Design system before pixels

A professional interface is consistent because its decisions were made once, up front, and then reused. Slop is what happens when every element is styled on the spot. Before building any new surface (or restyling one), establish - or read - the system below. If the project already has tokens, **use them** and only fill gaps; prime directive 5 still applies.

Order of work: **pick a direction (section 9) -> write the brief -> set tokens -> build.** Never start from component code.

---

## 1. Type scale

Pick a **ratio**, a **base size**, and stop at 5-7 steps.

| Ratio | Name | Feels | Use for |
|---|---|---|---|
| 1.125 | Major second | Quiet, dense | Tools, dashboards, data-heavy UI |
| 1.2 | Minor third | Balanced | Product UI, docs, dev tools |
| 1.25 | Major third | Confident | Marketing, consumer apps |
| 1.333 | Perfect fourth | Dramatic | Editorial, launch pages (few headings, big contrast) |

Compute `base * ratio^n`, then round to whole pixels (or 2 px steps above 24). Example, base 16 @ 1.25: 12.8 / **16** / 20 / 25 / 31 / 39 / 49 -> use 13 / 16 / 20 / 24 / 32 / 40 / 48.

| Role | Line height | Tracking | Weight |
|---|---|---|---|
| Display (>= 40 px) | 1.0-1.1 | -0.02em to -0.03em (never below -0.04em) | 600-700, or 400-500 for a serif display |
| Headings (20-32 px) | 1.15-1.3 | -0.01em to -0.02em | 600 |
| Body (14-18 px) | 1.5-1.65 | 0 | 400 |
| UI / labels (12-14 px) | 1.3-1.45 | 0 to +0.01em | 500 |
| Overline / all-caps labels | 1.2 | +0.04em to +0.08em | 500-600, used sparingly |

Rules:
- **Measure**: body text 45-75 characters per line, aim for ~65 (`max-w-prose` / `max-w-[65ch]`).
- **Families**: one UI face; optionally one display face (serif or distinctive sans) and one mono for code and data. Never three expressive faces.
- **Hierarchy by size + weight**, then color. A muted tone is the last tool, not the first.
- Body text never below 14 px on product UI, 16 px on marketing and reading surfaces. Inputs at 16 px on mobile (prevents iOS zoom).
- `tabular-nums` on numbers in tables, prices, timers; `text-balance` on headings; `text-pretty` on paragraphs.

## 2. Spacing scale

- **Base unit 4 px**; scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 (Tailwind `1 2 3 4 6 8 12 16 24 32`). No arbitrary values.
- **Proximity ladder**: inside a control (4-8) < between related items (8-16) < between groups (24-32) < between sections (48-128). Every layout uses at least three distinct rungs; if everything is `gap-4`, nothing is grouped.
- **Section rhythm** is a token, not a per-section guess (e.g. marketing `py-16 md:py-24`, product pages `py-8`).
- Container widths: reading 65ch; app content 1200-1280 px; marketing 1120-1280 px; consistent horizontal padding (`px-4 sm:px-6 lg:px-8`).

## 3. Color

Structure, in OKLCH (perceptually even, what shadcn and Tailwind v4 use):

1. **Neutral ramp** (11 steps, 50-950) with a *slight* hue (cool ~250-260, warm ~50-80, or pure 0 chroma). Chroma 0.002-0.02. Surfaces, text, borders all come from here.
2. **One accent** (brand / primary). Used for the primary action, focus ring, selected state, key links. Not for decoration.
3. **Semantic states**: success (green ~145-155), warning (amber ~70-85), danger (red ~25-30), info (often the accent or a blue). Only for state.
4. **Data viz palette** (optional, charts only).

60/30/10 as a sanity check: ~60% base surface, ~30% secondary surfaces and text, ~10% accent.

**Contrast targets (WCAG 2.2 AA)**:
- Body text and small text: **>= 4.5:1** against its actual background.
- Large text (>= 24 px, or >= 18.66 px bold): **>= 3:1**.
- UI components and graphical objects (input borders that identify the control, icons that carry meaning, focus indicators): **>= 3:1** against adjacent colors.
- Focus indicator: visible, >= 2 px, not obscured (SC 2.4.11 Focus Not Obscured, 2.4.7 Focus Visible).
- Reference points: Tailwind `neutral-500` (`oklch(0.556 0 0)`) on white is ~4.7:1 (passes); `neutral-400` is ~2.6:1 (fails for text). Muted text on light backgrounds lives at L <= ~0.56.
- Placeholder text is exempt from 4.5:1 only in theory; make it at least 3:1 and never use it as a label.

Accent rules: one hue; test white text on the accent (>= 4.5:1) or use dark text on light accents; provide an accent-hover (+-0.04 L) and an accent-subtle (high L, low C) for selected backgrounds.

## 4. Radius, shadow, border (the surface language)

Pick **one surface strategy** per product and write it down:

| Strategy | Look | Radius base | Shadows | Borders |
|---|---|---|---|---|
| **Border** | Crisp, tool-like | 4-6 px | None or 1 tight shadow on overlays only | 1 px neutral-200 (dark: neutral-800) carries structure |
| **Shadow** | Soft, product | 8-12 px | 2-layer: tight + ambient, neutral color, <= 8% opacity each | Hairline or none |
| **Tonal** | Calm, editorial | 0-4 px | None | Rules (dividers) and fills (neutral-50/100) group content |

- **Radius scale**: 3-4 tokens max (e.g. `sm` 4, `md` 6, `lg` 10, `xl` 16). Size-proportional: chips and inputs small, cards medium, sheets and modals large. Nested: inner = outer - padding. `rounded-full` only for avatars, pills that are truly pills, and icon buttons.
- **Shadow scale**: 3 tokens (`sm` for raised controls, `md` for cards/popovers, `lg` for modals). No colored shadows, no zero-offset glows.
- **Elevation in dark mode**: lighter surface tone per level instead of stronger shadows.

## 5. Density modes

| Mode | Row / control height | UI text | Gaps | Use |
|---|---|---|---|---|
| Compact | 28-32 px | 13 px | 4-8 | Tables, IDEs, admin, trading |
| Comfortable (default) | 36-40 px | 14 px | 8-16 | Product apps, settings |
| Spacious | 44-48 px | 16 px | 16-24 | Consumer, onboarding, marketing, touch-first |

Touch targets stay >= 44x44 px on touch devices regardless of visual density (pad the hit area). If a product needs both, expose density as a token (`data-density="compact"`) rather than restyling components ad hoc.

## 6. Iconography

- **One set** (lucide by default with shadcn; or Phosphor, Tabler, Heroicons - pick one). Never mix sets.
- **One stroke width** (1.5 or 2) and **two or three sizes** tied to text size (16 px with 14 px text, 20 px with 16-18 px text).
- Icons align to the text's cap height / center; `shrink-0`; color inherits `currentColor`.
- Icons label actions and objects (nav, toolbars, status, file types). They do not decorate headings or replace words. Icon-only buttons need `aria-label` and usually a tooltip.
- No emoji as icons. No sparkles as a generic "AI" marker.

## 7. Dark mode

Dark mode is a second design, not `invert()`:
- Background is near-black with the neutral hue (L 0.13-0.17), not `#000`. Text is off-white (L 0.92-0.96), not `#fff`.
- **Elevation = lighter surfaces** (each level +0.03-0.05 L). Shadows mostly disappear; borders do more work.
- **Desaturate and lighten accents** (raise L ~0.1, lower C slightly) so they don't vibrate; re-check contrast both ways.
- Semantic colors get dark-mode variants; subtle backgrounds become low-L tints, not opaque fills.
- Images and illustrations: check that transparent PNGs and diagrams still read; dim large bright imagery slightly.
- Ship both modes or one deliberately; never an untested second mode.

## 8. Tailwind v4 tokens (`@theme`)

shadcn-compatible pattern: raw values in `:root` / `.dark`, mapped into Tailwind utilities with `@theme inline`, and non-color scales in `@theme`. Example uses the **Tool / Utility** preset from section 9.

```css
@import "tailwindcss";

@custom-variant dark (&:is(.dark *));

:root {
  --background: oklch(0.99 0.002 260);
  --foreground: oklch(0.145 0.005 260);
  --muted: oklch(0.965 0.003 260);
  --muted-foreground: oklch(0.52 0.012 260);       /* 5.3:1 on background */
  --card: oklch(1 0 0);
  --card-foreground: var(--foreground);
  --border: oklch(0.91 0.005 260);
  --input: oklch(0.87 0.007 260);
  --primary: oklch(0.53 0.19 258);                  /* white text: 5.4:1 */
  --primary-foreground: oklch(0.99 0 0);
  --ring: oklch(0.53 0.19 258);
  --destructive: oklch(0.55 0.2 27);
  --success: oklch(0.55 0.14 150);
  --warning: oklch(0.75 0.15 75);
  --radius: 0.375rem;                                /* 6px base */
}

.dark {
  --background: oklch(0.16 0.006 260);
  --foreground: oklch(0.95 0.004 260);
  --muted: oklch(0.21 0.007 260);
  --muted-foreground: oklch(0.71 0.012 260);        /* 7.5:1 */
  --card: oklch(0.19 0.007 260);                     /* lighter = higher */
  --card-foreground: var(--foreground);
  --border: oklch(0.27 0.008 260);
  --input: oklch(0.32 0.01 260);
  --primary: oklch(0.68 0.15 255);                   /* lighter, less chroma */
  --primary-foreground: oklch(0.16 0.006 260);
  --ring: oklch(0.68 0.15 255);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-ring: var(--ring);
  --color-destructive: var(--destructive);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --radius-sm: calc(var(--radius) - 2px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 4px);
}

@theme {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono Variable", ui-monospace, monospace;

  /* 14px base, ratio 1.125 */
  --text-xs: 0.75rem;    --text-xs--line-height: 1rem;
  --text-sm: 0.8125rem;  --text-sm--line-height: 1.25rem;
  --text-base: 0.875rem; --text-base--line-height: 1.375rem;
  --text-lg: 1rem;       --text-lg--line-height: 1.5rem;
  --text-xl: 1.125rem;   --text-xl--line-height: 1.625rem;
  --text-2xl: 1.375rem;  --text-2xl--line-height: 1.75rem;  --text-2xl--letter-spacing: -0.01em;
  --text-3xl: 1.75rem;   --text-3xl--line-height: 2.125rem; --text-3xl--letter-spacing: -0.015em;

  --shadow-sm: 0 1px 2px oklch(0 0 0 / 0.05);
  --shadow-md: 0 1px 2px oklch(0 0 0 / 0.06), 0 4px 12px oklch(0 0 0 / 0.06);
  --shadow-lg: 0 2px 4px oklch(0 0 0 / 0.06), 0 12px 32px oklch(0 0 0 / 0.1);
}
```

Tailwind v3 projects: put the same values in `tailwind.config` `theme.extend` and CSS variables in `globals.css`; see `stack-setup.md`.

---

## 9. Directions (pick one deliberately)

A direction is a coherent bundle of decisions. Pick the one that matches the product and its users - **write down why** - then adapt. Never mix two directions on one surface. If none fits, define a fifth with the same fields; do not fall back to "default shadcn".

### A. Tool / Utility
- **For**: dashboards, admin, editors, internal tools, B2B SaaS app surfaces.
- **Quality bar**: Linear, Vercel dashboard, GitHub, Raycast, Height.
- **Type**: one neo-grotesk UI sans (Inter, Geist, or similar), base 14 px, ratio 1.125, weights 400/500/600. Mono for IDs and code.
- **Spacing / density**: compact-to-comfortable; 32-36 px rows; gaps 4-16.
- **Color**: cool neutral (hue ~260, C <= 0.012); one accent, e.g. blue `oklch(0.53 0.19 258)`; status colors carry meaning in tables.
- **Surface**: border strategy; radius 6 px base (4 / 6 / 10); shadows only on overlays.
- **Motion**: 100-200 ms, no entrance choreography, no hover lift.
- **Signature**: keyboard-first, density, precise alignment, excellent empty/loading states.

### B. Editorial
- **For**: docs, blogs, long-form, changelogs, publications, portfolio writing.
- **Quality bar**: Stripe Press, The Pudding, Craig Mod, Are.na, a well-set Substack.
- **Type**: a serif or characterful display face for headings (Source Serif 4, Tiempos-style, or a distinctive grotesk) + readable body (serif or sans) at 18 px, ratio 1.333, generous line-height 1.6-1.7, measure 60-70ch.
- **Spacing / density**: spacious; large vertical rhythm; wide margins.
- **Color**: warm paper neutral (bg `oklch(0.985 0.008 85)`, ink `oklch(0.2 0.01 60)`), one ink accent for links (e.g. deep red `oklch(0.48 0.16 28)`, 6.8:1 on paper).
- **Surface**: tonal strategy; radius 0-4 px; rules and whitespace instead of cards; no shadows.
- **Motion**: nearly none; reading is the experience.
- **Signature**: typography, footnotes/sidenotes, real images with captions.

### C. Warm Consumer
- **For**: consumer apps, health, food, travel, education, onboarding-heavy products.
- **Quality bar**: Airbnb, Headspace, Duolingo (restrained parts), Cash App, Arc.
- **Type**: a friendly humanist or rounded-terminal sans (Figtree, Nunito Sans, General Sans-style), base 16 px, ratio 1.25, headings 600-700.
- **Spacing / density**: spacious; 44-48 px controls; touch-first.
- **Color**: warm neutral (hue ~50-75, C ~0.01-0.02), one warm or natural accent, e.g. terracotta `oklch(0.56 0.15 38)` (white text 5.0:1) or a green; illustration palette derived from the accent.
- **Surface**: shadow strategy; radius 12 px base (8 / 12 / 20); soft two-layer shadows.
- **Motion**: springy-but-short on occasional UI; one delightful success moment per flow.
- **Signature**: real photography or a custom illustration style, human copy, generous empty states.

### D. Technical / Dev
- **For**: developer tools, APIs, infra, CLIs, open-source project sites, docs for engineers.
- **Quality bar**: Stripe docs, Tailwind docs, Fly.io, Railway, Warp, Resend.
- **Type**: a precise sans (Geist, Inter, IBM Plex Sans) + a real mono (Geist Mono, JetBrains Mono, Berkeley-style) used for code, commands and data - not for body copy. Base 15-16 px, ratio 1.2.
- **Spacing / density**: comfortable; code blocks and tables are first-class.
- **Color**: dark-first is common but optional; cool neutral (bg `oklch(0.15 0.008 250)`, text `oklch(0.95 0.005 250)`), one signal accent, e.g. green `oklch(0.78 0.16 150)` on dark (10:1) or `oklch(0.52 0.13 155)` on light (5:1). Syntax highlighting is the only place many hues coexist.
- **Surface**: border strategy; radius 4-6 px; 1 px borders, subtle grid or dot pattern at most once.
- **Motion**: functional; a typing/terminal demo is the one allowed signature moment.
- **Signature**: copyable commands, real code samples that run, precise numbers (latency, limits, pricing).

### Choosing

| Signal from the request / product | Direction |
|---|---|
| Users spend hours in it daily; data, lists, tables | A Tool / Utility |
| Users mainly read | B Editorial |
| Non-technical consumers, emotional or lifestyle domain | C Warm Consumer |
| Users are developers; code, APIs, terminals | D Technical / Dev |
| Marketing site for any of the above | The product's direction, opened up one density step |

"Professional" without more context means **A** for app surfaces and **A or D** for marketing, executed with restraint. It never means gradients and glass.
