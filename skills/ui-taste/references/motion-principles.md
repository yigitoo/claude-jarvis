# Motion principles

Values to use when no project tokens exist. If the project already has motion tokens (Animate UI tokens, a `motion.ts`, CSS variables), use those instead.

## 1. Purpose test

Before animating, name the purpose in one word. If none fits, don't animate.

| Purpose | Meaning | Example |
|---|---|---|
| Feedback | Answers an input | Button press scale 0.97, toggle thumb slide |
| Spatial | Shows where something came from / went | Popover growing from its trigger, sheet sliding from its edge |
| State | Makes a change legible | Tab indicator gliding, number ticking, accordion height |
| Continuity | Same object, new place | `layoutId` card -> detail, list reorder |
| Delight | Rare, earned moment | Success confetti, first-load hero, empty-state illustration |

## 2. Duration tokens

| Token | ms | Use |
|---|---|---|
| `instant` | 0-80 | Keyboard-triggered UI used all day (⌘K open), hover color |
| `fast` | 120-160 | Press feedback, tooltips, menu items, checkbox |
| `base` | 200-240 | Popovers, dropdowns, toasts in, tabs |
| `slow` | 280-350 | Dialogs, sheets, drawers, accordion |
| `scene` | 400-800 | Page entrance, hero choreography, onboarding |

Exit = 60-75% of the enter duration. Larger distance = slightly longer duration; never exceed ~500 ms for anything the user triggered in product UI.

## 3. Easing

```css
:root {
  --ease-out:    cubic-bezier(0.23, 1, 0.32, 1);    /* default: entering, responding */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);   /* elements moving on-screen A -> B */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);    /* sheets / drawers (iOS-like) */
}
```

- **ease-out**: almost everything that appears or responds.
- **ease-in-out**: something already visible moving to a new position.
- **ease-in**: only for things leaving *for good* and only when short; never for entrances.
- **linear**: progress bars, marquees, spinners, scroll-scrubbed values.
- Built-in CSS `ease` / `ease-in-out` keywords are too weak for UI - use the custom curves.

## 4. Springs (Motion)

Prefer `visualDuration` + `bounce`: it reads like a duration and composes with tempo.

```ts
export const spring = {
  press:     { type: "spring", visualDuration: 0.15, bounce: 0 },
  ui:        { type: "spring", visualDuration: 0.25, bounce: 0.1 },  // popovers, tabs, layout
  surface:   { type: "spring", visualDuration: 0.35, bounce: 0.05 }, // dialogs, sheets
  playful:   { type: "spring", visualDuration: 0.5,  bounce: 0.3 },  // rare delight only
} as const
```

- Bounce > 0.2 only for delight moments (success, toggles in playful brands, drag release).
- Springs are interruptible and carry velocity - prefer them for anything gesture-driven or that can be re-triggered mid-flight.
- Negative `bounce` (overdamped) is valid in Motion 13.5+ for a heavy, settled feel.

## 5. Distances and scales

| Element | Enter from |
|---|---|
| Popover / dropdown / tooltip | `opacity 0, scale 0.95-0.97`, transform-origin at the trigger (Radix: `origin-(--radix-popover-content-transform-origin)`; Base UI: `origin-(--transform-origin)`) |
| Dialog | `opacity 0, scale 0.96`, from center; overlay fades only |
| Toast | `y: 8-16px` from its edge + opacity |
| Page section reveal | `y: 12-24px` + opacity (+ optional `blur(4px)` -> 0) |
| Never | `scale: 0` (looks like a glitch), > 40 px slides in product UI |

## 6. Stagger

- 20-50 ms per item, cap total stagger at ~300 ms (stagger the first 6-8 items, show the rest together).
- Never stagger table rows, search results, or anything that re-renders often.
- Motion: `transition={{ delayChildren: stagger(0.04) }}` with variants; GSAP: `stagger: { each: 0.04, from: "start" }`.

## 7. Performance

- Animate `transform` and `opacity` (GPU-composited). `filter`/`clip-path` are OK in small doses.
- Never animate `width`, `height`, `top`, `left`, `margin`, `box-shadow` per frame. Use Motion `layout`, AutoAnimate, or GSAP `Flip`. For shadows, cross-fade a pseudo-element's opacity.
- In React, drive continuous values with **motion values** (`useMotionValue`, `useTransform`, `useSpring`, `useScroll`) - never `setState` per frame.
- `will-change: transform` only during the animation, not globally.
- Pause off-screen loops (IntersectionObserver / `useInView`); pause WebGL when the tab is hidden.
- Lazy-load heavy effects (`next/dynamic` with `ssr: false` for WebGL; `LazyMotion` + `m` to trim Motion's bundle).

## 8. Accessibility

- Wrap the app: `<MotionConfig reducedMotion="user">` - Motion then drops transform/layout animations and keeps opacity for users who ask.
- Many L5 components (Motion Primitives, React Bits) do not check reduced motion themselves - the `MotionConfig` wrapper covers Motion-based ones; for GSAP/WebGL ones, gate with `gsap.matchMedia("(prefers-reduced-motion: no-preference)")` or render a static fallback.
- Tailwind: `motion-safe:` / `motion-reduce:` variants for CSS animations.
- Reduced motion is not "no feedback": keep opacity fades and color changes.
- No flashing more than 3 times per second. No auto-playing parallax that can't be stopped.
- Infinite animations (marquees, shimmer) need a pause on hover/focus or under reduced motion.
- Animated text must stay real text for screen readers (`aria-label` on the wrapper, `aria-hidden` on split spans) - check what the component does.

## 9. Interaction details that separate good from great

- Press feedback on pointer down (`whileTap={{ scale: 0.97 }}` / `active:scale-[0.97]`), not on click.
- Gate hover effects to real pointers: `@media (hover: hover) and (pointer: fine)` (Tailwind v4's `hover:` already wraps itself in `@media (hover: hover)`; on v3 write the media query yourself).
- Tooltips: delay the first one (~400-600 ms), then instant for neighbors while the group is "warm".
- Drag release uses the gesture's velocity (springs / `InertiaPlugin`), and dismiss thresholds consider velocity, not only distance.
- Swap content (icon -> check, label -> label) with a short cross-fade + `blur(2px)` bridge instead of a hard cut.
- Popovers and menus: animate in, *don't* animate between items while arrowing with the keyboard beyond a quick highlight move.
- Avoid layout shift: reserve space for content that animates in (skeletons with final dimensions).
