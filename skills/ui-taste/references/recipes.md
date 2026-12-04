# Recipes

Section-level blueprints. Each lists the register, the stack, the motion budget, and what to avoid. Adapt to the project's base and installed libraries - these are starting points, not templates to paste.

---

## 1. Landing hero (marketing)
- **Stack**: shadcn `Button`, Motion Primitives `text-effect` (or Magic UI `text-animate`), Magic UI `safari`/`iphone` mockup with a *real* product screenshot, Magic UI `dot-pattern` masked.
- **Layout**: left-aligned or centered headline (<= 8 words, `text-balance tracking-tight`), one-sentence subhead (`text-muted-foreground`), primary + secondary CTA, visual below or right.
- **Motion**: headline fades in per word once (~600 ms total), subhead/CTAs follow at +100 ms, visual rises 16 px with opacity. Nothing loops except, optionally, one slow ambient pattern.
- **Hero effect slot (pick one)**: mockup with `border-beam` · `globe` · React Bits background (`Silk`/`Aurora`, lazy-loaded, muted to brand colors).
- **Avoid**: gradient text + glow + particles + typing animation together.

## 2. Logo rail / social proof
- Magic UI `marquee` with `pauseOnHover`, grayscale logos at ~60% opacity -> full on hover, fade edges with a gradient mask. Linear easing, 30-60 s per loop. Static row under reduced motion.

## 3. Feature bento
- Magic UI `bento-grid` (or plain CSS grid) with 4-6 cells of varied spans; each cell = title + one sentence + a *live* or realistic UI fragment.
- At most one cell with motion (`animated-beam` integration diagram, `animated-list` notifications, or Motion Primitives `animated-number`).
- Hover: border color + tiny lift via shadow change; no scale.

## 4. Pricing
- shadcn `Card`s (3 tiers, middle highlighted by border/`Badge`, not by size), `ToggleGroup` monthly/yearly with Motion Primitives `animated-background` pill, prices with `sliding-number`/`animated-number` + `tabular-nums`.
- Feature list with check icons, consistent order across tiers; FAQ via `Accordion` below.
- **Avoid**: three different colors for three tiers, strike-through fake discounts.

## 5. Dashboard (tool register)
- shadcn `Sidebar` + `Card` stats + `Chart` + data `Table`; `Skeleton` with final layout while loading; `Empty` for no data.
- **Motion**: none on load except skeleton -> content cross-fade (150 ms). Numbers update with a quick ticker. Row add/remove via AutoAnimate. Sidebar collapse uses the component's built-in transition.
- **Avoid**: L5 effects, staggered card entrances on every navigation, WebGL.

## 6. Settings page
- `Tabs` or sidebar sections; forms with `FieldGroup`/`Field`; save bar that appears (slide up 8 px + fade) only when dirty; `toast.success` on save; destructive actions in a separate `Card` with `AlertDialog`.
- Optional: Animate UI on tabs/switches for a premium feel.

## 7. Command palette
- shadcn `CommandDialog` (cmdk) + ⌘K listener + visible search button with `Kbd`. Groups: Recent, Navigation, Actions, Settings. Near-instant open. See `libraries/cmdk.md`.

## 8. Responsive dialog/drawer
- Desktop: `Dialog`; mobile (< 768 px): `Drawer` with the same inner form component. Switch with a `useMediaQuery` hook (client only; render nothing until mounted to avoid mismatch, or default to Dialog).

## 9. List with add/remove/reorder
- Simple: AutoAnimate on the `<ul>`. Draggable reorder: Motion `Reorder.Group`/`Reorder.Item` (keyboard reorder supported in v14). Removal with Undo toast.

## 10. Card -> detail (shared element)
- Motion `layoutId` on image + title in both list and detail views inside `AnimatePresence`; or Motion Primitives `morphing-dialog` for a ready-made version. `surface` spring (~350 ms, low bounce). Escape and backdrop click close; focus returns to the card.

## 11. Page / route transitions
- App UI: none or a 150 ms cross-fade. Marketing: Motion `AnimateView` (React 19.3+) or the View Transitions API with a subtle fade/slide; Animate UI `components-page-transition` registry item. Never block navigation on an exit animation > 200 ms.

## 12. Scroll storytelling (expressive marketing)
- GSAP ScrollTrigger timeline, 1-2 pinned sections, `scrub: 0.6`, SplitText line masks for headlines, `gsap.matchMedia()` for mobile and reduced-motion variants. Rest of the page: normal scrolling with light `in-view` reveals.

## 13. Onboarding / empty state
- Illustration or icon, one sentence, one primary action. A single delight moment allowed on completion (Magic UI `confetti` once, or a checkmark draw).

## 14. Toast patterns
- Async: `toast.promise`. Destructive: act + "Undo". Background events: neutral toast with action. Errors that block: inline, not toast.

## 15. AI chat surface
- shadcn chat primitives: `MessageScroller` (owns scroll/stick-to-bottom), `Message`, `Bubble`, `Attachment`, `Marker`; agent steps with `Trace`; markdown with `typeset typeset-chat`. Thinking state: Motion Primitives `text-shimmer`. Don't animate each streamed token.
