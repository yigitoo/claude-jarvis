# Taste

Taste is a set of decisions you can explain. Every rule here has a reason; break a rule only when you can state a better one.

## 1. Decide the register first

| Register | Examples | Density | Motion | Effects |
|---|---|---|---|---|
| **Tool** | Dashboards, admin, editors, settings | High (compact spacing, 13-14 px UI text) | Fast, functional only | None |
| **Product** | SaaS app surfaces, onboarding, checkout | Medium | Purposeful, springy-subtle | One accent per screen |
| **Editorial** | Docs, blogs, changelogs | Low, reading-optimized (60-75 ch lines) | Minimal | None |
| **Marketing** | Landing, pricing, launch pages | Low, generous whitespace | Choreographed entrances | One hero effect + supporting accents |
| **Expressive** | Portfolios, campaigns, event sites | Varies | Bold, scroll-driven | React Bits / GSAP territory |

Ask (or infer from the brand) which register each page is in. Most "generic AI UI" comes from applying marketing effects to tool surfaces, or tool density to marketing pages.

## 2. Layout and spacing

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px (Tailwind `1, 2, 3, 4, 6, 8, 12, 16, 24, 32`). Never arbitrary values like `mt-[13px]`.
- **Proximity**: space inside a group < space between groups. If everything has `gap-4`, nothing is grouped.
- Use `flex`/`grid` with `gap-*`; not `space-x/y-*`, not margins between siblings.
- Max content width for text: `max-w-prose` (~65 ch). Landing sections: `max-w-6xl` / `max-w-7xl` container with consistent horizontal padding (`px-4 sm:px-6 lg:px-8`).
- Vertical rhythm on marketing: section padding `py-16 md:py-24 lg:py-32`. Don't vary it randomly section by section.
- Align to a grid. Left-align text by default; center only short headlines and CTAs.
- Use `size-*` for squares, `truncate` for single-line overflow, `line-clamp-*` for multi-line.

## 3. Typography

- One sans for UI (Geist, Inter, Figtree, Manrope...) + optional one display or mono. Never three families.
- Type scale (marketing): 14 / 16 / 18 / 20 / 24 / 32 / 48 / 64-72. Product UI rarely needs more than 4 sizes.
- Headings: tight tracking (`tracking-tight`, display sizes `tracking-tighter`), `text-balance`. Body: `text-pretty`, line-height 1.5-1.7.
- Weight contrast beats size contrast in dense UI (500 vs 400, 600 for titles). Avoid 300 on screens below 16 px.
- Numbers in tables, prices, stats, timers: `tabular-nums`.
- Muted text = `text-muted-foreground`, not lower opacity on black (opacity muddies on colored backgrounds).
- Long-form content: wrap rendered HTML/markdown with shadcn **typeset** (`<div className="typeset">`) rather than ad-hoc prose styles.

## 4. Color

- Work in the project's semantic tokens (OKLCH in shadcn): `background/foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `chart-*`.
- 60/30/10: neutral surfaces / secondary surfaces / one accent. Accent marks *the* action, not decoration.
- Status colors only for status. Don't color-code things that aren't states.
- Dark mode is a separate design, not an inversion: surfaces get lighter with elevation, shadows weaken, borders do more work, saturated colors get toned down.
- Contrast: body text >= 4.5:1, large text and UI glyphs >= 3:1. Gray-on-gray placeholder text is the most common failure.
- Gradients: one direction, low hue distance, purposeful (brand moment or depth). The rainbow/purple-blue "AI gradient" reads as template.

## 5. Depth and surfaces

- Pick a surface strategy and keep it: **borders** (crisp, tool-like), **shadows** (soft, product), or **tonal fills** (calm, editorial). Mixing all three on one card is noise.
- Radius scale from the theme (`--radius`); nested radii: inner = outer - padding.
- Shadows: layered and subtle (two shadows: tight + ambient), never pure black at high opacity.
- Glass/blur: only over rich imagery or video, never over flat white, and always with a solid fallback for contrast.

## 6. Components and states

- Every interactive element has visible hover, focus-visible (ring), active, disabled, and loading states.
- One primary button per view; secondary actions `variant="outline"` or `ghost`.
- Forms: label above input, helper text below, errors inline with `aria-invalid`; submit button shows pending state (Spinner + `disabled`), never just a toast.
- Empty states: explain what goes here + one action. Use `Empty`.
- Loading: Skeleton with the final layout for > 300 ms; nothing for < 300 ms; progress for known durations.
- Errors: say what happened and what to do, in human words.
- Tables: right-align numbers, left-align text, sticky header for long lists, row hover subtle.

## 7. Content

- Real or realistic copy. Short headlines (< 8 words), benefit before feature.
- Never invent customer logos, testimonials, ratings, or metrics of real companies. Use clearly fictional names or ask for real data.
- Icons: one family (lucide is shadcn's default), consistent stroke and size; icons support labels, they rarely replace them.
- Images: consistent aspect ratios, `object-cover`, real alt text; avoid stock-photo clichés.

## 8. The "make it premium" pass

When asked to make a UI feel better, do these in order and stop when it's good:

1. Fix spacing and alignment (most of the gain).
2. Reduce: remove one color, one border, one font size, one effect.
3. Fix type: tracking on headings, line-height on body, weight hierarchy.
4. Add states: hover/focus/pressed/empty/loading.
5. Add micro-motion: press feedback, popover origins, tab indicator, number transitions.
6. Only then add one signature moment (hero effect, shared-element transition, delightful success).

## 9. Self-critique questions

- What is the one thing the user should do on this screen? Is it the most prominent element?
- If I remove this effect, does anything get worse? If not, remove it.
- Does it look intentional in grayscale? (Hierarchy that depends on color is fragile.)
- Does it work at 375 px wide, with long German words, with 0 items and with 1,000 items?
- Would a design engineer at Linear/Vercel/Stripe ship this? What would they cut?
