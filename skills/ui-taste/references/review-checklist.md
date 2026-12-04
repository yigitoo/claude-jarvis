# Review checklist

Run before declaring UI work done, and use it as the rubric when asked to review/audit. Report findings as: **severity (must / should / nit) - location - problem - fix**.

## Direction & system
- [ ] A direction was chosen deliberately (`design-system.md` section 9, or the project's own system) and a 5-line brief exists (SKILL.md section 6).
- [ ] Tokens set before components: type scale (one ratio, 5-7 steps), spacing scale, neutral ramp + one accent + states, radius/shadow/border language, density mode.
- [ ] The default shadcn theme was adapted to the direction (neutral hue, accent, radius, font), not left untouched.

## Anti-slop
- [ ] `node <skill-dir>/scripts/slop-scan.mjs <src>` run; every finding fixed or justified (exceptions recorded in `.slopscanrc.json`).
- [ ] `anti-slop.md` section 4 quick self-test passes on the screenshots (swap-the-logo test, accent count, effect count, H1 read-aloud, 25% zoom primary action, consistent radii/shadows).
- [ ] No hype copy, fake proof, Title Case, exclamation marks, emoji icons, sparkles-as-AI, generic "Get started"-only CTAs.

## Structure & system
- [ ] Uses existing project components/tokens; no duplicate Button/Dialog implementations.
- [ ] One primitive library (Base UI *or* Radix *or* React Aria); one general motion engine per surface.
- [ ] Semantic color tokens only; no raw palette classes or `dark:` color hacks; no arbitrary spacing values.
- [ ] Composition rules respected (Field/FieldGroup forms, items in groups, Titles on overlays).

## Visual taste
- [ ] Clear primary action per view; hierarchy readable in grayscale.
- [ ] Spacing grouped by proximity; consistent section rhythm.
- [ ] <= 2 font families, limited sizes; headings tight, body comfortable; `tabular-nums` on numbers.
- [ ] One hero effect max per viewport; no "AI slop" pattern (see `anti-slop.md` and SKILL.md section 8).
- [ ] Light **and** dark mode both designed (not just inverted); contrast >= 4.5:1 for body text.
- [ ] Real or clearly placeholder content - no fake real-company logos/testimonials.

## States
- [ ] Hover, focus-visible, active, disabled for every interactive element.
- [ ] Loading (skeleton matches final layout), empty, error, success states exist.
- [ ] Long text, 0 items, many items, narrow (375 px) widths handled.

## Motion
- [ ] Every animation has a purpose word; frequency budget respected (fast for frequent UI).
- [ ] Only transform/opacity/filter/clip-path animated in hot paths; no layout thrash.
- [ ] Exits faster than entrances; nothing user-triggered waits > ~300 ms.
- [ ] Origins anchored to triggers; ease-out for entrances; no ease-in on entrances.
- [ ] Interruptible (spam-click the trigger: no stuck or jumping states).
- [ ] `prefers-reduced-motion` honored (`MotionConfig reducedMotion="user"`, `gsap.matchMedia`, `motion-reduce:`), with opacity feedback preserved.
- [ ] Infinite loops pause on hover/off-screen/reduced motion.

## Accessibility
- [ ] Keyboard: tab order, Escape closes overlays, focus trapped in modals and restored on close.
- [ ] Screen readers: labels on icon buttons, Titles on dialogs, animated/split text still readable.
- [ ] Touch targets >= 44x44 px on mobile; hover-only affordances have tap equivalents.

## Performance
- [ ] Heavy effects (WebGL, globe, particles, GSAP pinning) lazy-loaded, not in LCP path.
- [ ] No `setState` per animation frame; motion values / GSAP for continuous values.
- [ ] Client boundaries minimal (`"use client"` on leaf components, not pages).
- [ ] No unused registry components or dependencies left behind.

## Licensing
- [ ] If the product is a template/UI kit for sale: no React Bits or Animate UI components inside (Commons Clause). See `licensing.md`.

## Scored self-critique (mandatory for visual work)

Screenshot first, then score from the images, not from memory of the code. Minimal Playwright sketch (use the project's dev server URL; `npx playwright install chromium` once if needed):

```js
// shots.mjs - node shots.mjs http://localhost:3000/
import { chromium } from "playwright"
const url = process.argv[2] ?? "http://localhost:3000/"
const browser = await chromium.launch()
for (const [w, h] of [[1440, 900], [375, 812]]) for (const scheme of ["light", "dark"]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: "reduce" })
  await page.goto(url, { waitUntil: "networkidle" })
  await page.screenshot({ path: `shot-${w}-${scheme}.png`, fullPage: true })
  await page.close()
}
await browser.close()
```

If the project toggles dark mode with a class instead of `prefers-color-scheme`, add `.dark` to `<html>` via `page.evaluate` before the dark shots. Then read each PNG and score:

| Dimension | 1-2 (fix) | 3 (fix) | 4 (ship) | 5 |
|---|---|---|---|---|
| Hierarchy | Everything equal weight | Primary exists but competes | One clear primary; order readable at 25% zoom | Also reads in grayscale and blurred |
| Typography | Ad-hoc sizes, 3+ families | Scale mostly followed | Token scale, 2 families max, display tracking, 45-75ch | Distinct voice that fits the direction |
| Spacing rhythm | Arbitrary or uniform gaps | Scale used, grouping weak | Scale only; group < between-group < section | Rhythm consistent across every section |
| Color restraint | Multiple accents, gradients, glow | One accent but decorative use | Neutrals + 1 accent + states; AA contrast | Accent marks only the key action/state |
| Motion purpose | Scroll-fade everything, bounce | Some unjustified motion | Every animation has a reason; within budget | Motion explains space/state; reduced-motion clean |
| Copy specificity | Hype words, fake proof | Generic but harmless | Concrete nouns/outcomes, sentence case | Copy could only belong to this product |
| Accessibility | Fails keyboard or contrast | Minor gaps (labels, targets) | WCAG 2.2 AA, keyboard, focus, 44 px | Also screen-reader tested flows |
| Polish & states | Happy path only, default look | States partly designed | All states; edges aligned; theme adapted | Details a designer would notice (selection, caret, scrollbar, focus ring themed) |

Rule: **any dimension below 4 is a must-fix**. Fix, re-screenshot, re-score. Report the final table with one line of evidence per row. If screenshots were impossible, say so and mark the visual rows "unverified" rather than scoring them.

## Verification commands
```bash
npx tsc --noEmit            # or the project's typecheck script
npm run lint
npm run build               # catches RSC/client boundary errors
node <skill-dir>/scripts/slop-scan.mjs src --strict
```
Then view in the browser: light/dark, 375 px and desktop, keyboard-only pass, OS reduced-motion on.
