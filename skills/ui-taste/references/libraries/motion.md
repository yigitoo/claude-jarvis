# Motion (formerly Framer Motion)

`motiondivision/motion` - the default animation engine for React UI. Stable line: **v14.x** (Dec 2026). Also has a vanilla JS API (`motion`) and Vue (`motion-v`).

## Use for
Enter/exit, layout animations, shared-element transitions, gestures (hover, press, drag, pinch), springs, scroll-linked values, reorderable lists, view/page transitions.

## Avoid for
Pure hover/color changes (CSS), heavy pinned scroll storytelling and SVG morphing (GSAP), "make this list smooth" with zero design (AutoAnimate).

## Install & import
```bash
npm i motion
```
```tsx
import { motion, AnimatePresence, LayoutGroup, MotionConfig, useScroll, useTransform, useSpring, useMotionValue, useInView, useAnimate, stagger } from "motion/react"
import * as motion from "motion/react-client"   // inside React Server Components
import { LazyMotion, domAnimation } from "motion/react"; import * as m from "motion/react-m" // slim bundle
import { animate, scroll, inView } from "motion"  // vanilla JS
```
`framer-motion` imports still work but new code should import from `motion/react`.

## The 90% API
```tsx
// Enter / exit
<AnimatePresence initial={false} mode="popLayout">
  {open && (
    <motion.div key="panel"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
      transition={{ type: "spring", visualDuration: 0.25, bounce: 0.1 }} />
  )}
</AnimatePresence>

// Press feedback
<motion.button whileTap={{ scale: 0.97 }} transition={{ type: "spring", visualDuration: 0.15, bounce: 0 }} />

// Layout + shared element
<motion.li layout />
<motion.div layoutId={`card-${id}`} />      // same layoutId in list and detail = continuity

// Tab indicator
{active === tab && <motion.span layoutId="tab-indicator" className="absolute inset-0 rounded-md bg-muted" />}

// Scroll-linked (no re-renders)
const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] })
const y = useTransform(scrollYProgress, [0, 1], [40, -40])
<motion.div style={{ y }} />

// Stagger children
const list = { show: { transition: { delayChildren: stagger(0.04) } } }
```

## Newer capabilities worth knowing (v13-v14)
- `press` gesture options: `count`, `hold`, `repeat` (double-press, long-press); `tap` prop to configure.
- `pinch` multitouch pinch/rotate gestures; `drag` in the vanilla JS API.
- `Reorder`: multidimensional, auto axis, RTL, keyboard grab-and-move.
- `scopeMotion` / `useScopeMotion`: scope default transitions, media queries and cleanup.
- `AnimateView` (`motion/react-animate-view`): view transitions built on React 19.3 `ViewTransition`.
- `animateLayout`: layout animations in vanilla JS; `stagger` with `grid` and `from: "edges" | "random"`.
- Hardware-accelerated independent transforms (`x`, `y`, `scaleX`...), negative spring `bounce` for overdamped feel.
Verify exact signatures in docs before using a newer API.

## Taste rules
- Wrap the app in `<MotionConfig reducedMotion="user">`.
- Springs for anything interactive; tweens with custom ease-out curves for fades.
- `initial={false}` on `AnimatePresence` for things present on first paint (don't animate the page on load unless it's a marketing entrance).
- Use `layout="position"` when only position changes (avoids text stretching); put `layout` on children too if they distort.
- Keep exit animations short; use `mode="popLayout"` so siblings don't wait.

## Gotchas
- Every file using Motion components/hooks needs `"use client"` (or use `motion/react-client` for simple server-side `motion.div`).
- `AnimatePresence` needs direct children with stable `key`s; conditionally rendered children *inside* it.
- `layout` animations use transforms: set `borderRadius`/`boxShadow` via `style` so Motion can correct distortion.
- Don't put `layout` on hundreds of nodes; scope with `LayoutGroup`/`layoutRoot`.
- Animating `height: "auto"` works, but for lists prefer `layout` or AutoAnimate.

## Agent resources
`npx motion-ai` installs the official `/motion` skill + MCP server; docs index at https://motion.dev/llms.txt. Motion+ (paid) adds premium examples - don't assume a user has it.
