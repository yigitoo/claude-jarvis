# Review checklist

Run before declaring UI work done, and use it as the rubric when asked to review/audit. Report findings as: **severity (must / should / nit) - location - problem - fix**.

## Structure & system
- [ ] Uses existing project components/tokens; no duplicate Button/Dialog implementations.
- [ ] One primitive library (Base UI *or* Radix *or* React Aria); one general motion engine per surface.
- [ ] Semantic color tokens only; no raw palette classes or `dark:` color hacks; no arbitrary spacing values.
- [ ] Composition rules respected (Field/FieldGroup forms, items in groups, Titles on overlays).

## Visual taste
- [ ] Clear primary action per view; hierarchy readable in grayscale.
- [ ] Spacing grouped by proximity; consistent section rhythm.
- [ ] <= 2 font families, limited sizes; headings tight, body comfortable; `tabular-nums` on numbers.
- [ ] One hero effect max per viewport; no "AI slop" pattern (see SKILL.md section 8).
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

## Verification commands
```bash
npx tsc --noEmit            # or the project's typecheck script
npm run lint
npm run build               # catches RSC/client boundary errors
```
Then view in the browser: light/dark, 375 px and desktop, keyboard-only pass, OS reduced-motion on.
