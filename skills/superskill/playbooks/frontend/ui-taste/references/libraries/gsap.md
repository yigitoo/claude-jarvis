# GSAP

`greensock/GSAP` - the timeline and scroll specialist. Current: **v3.15**. Since Webflow's acquisition, **GSAP and every plugin is free, including commercial use** (ScrollTrigger, ScrollSmoother, SplitText, MorphSVG, DrawSVG, Flip, Draggable, InertiaPlugin, MotionPathPlugin, ScrambleText, CustomEase, Observer, Physics2D...).

## Use for
Pinned/scrubbed scroll storytelling, long choreographed timelines, SVG draw/morph, motion paths, text splitting with masks, FLIP across complex DOM, physics/inertia dragging, framework-agnostic animation.

## Avoid for
Ordinary React UI state (dialogs, menus, tabs) - Motion or the component library handles it with less code. Don't mix GSAP and Motion on the same element.

## Install & setup (React)
```bash
npm i gsap @gsap/react
```
```tsx
"use client"
import gsap from "gsap"
import { useGSAP } from "@gsap/react"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText)   // once, in a shared client module
```

## The 90% API
```tsx
const scope = useRef<HTMLDivElement>(null)

useGSAP(() => {
  const mm = gsap.matchMedia()
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const tl = gsap.timeline({
      scrollTrigger: { trigger: ".story", start: "top top", end: "+=150%", scrub: 0.6, pin: true },
    })
    tl.from(".story h2", { yPercent: 20, autoAlpha: 0, ease: "power3.out" })
      .from(".story .card", { y: 40, autoAlpha: 0, stagger: 0.06 }, "<0.1")
  })
}, { scope })   // selectors are scoped; everything is reverted on unmount

// Event-driven animation inside the hook's context
const { contextSafe } = useGSAP({ scope })
const onEnter = contextSafe(() => gsap.to(".icon", { rotate: 8, duration: 0.2 }))
```

Text reveal with masks:
```ts
SplitText.create(".headline", { type: "lines,words", mask: "lines", autoSplit: true,
  onSplit: (self) => gsap.from(self.words, { yPercent: 100, stagger: 0.03, ease: "expo.out" }) })
```

## Taste rules
- `autoAlpha` instead of `opacity` (also toggles `visibility`).
- Eases: `power2/3.out`, `expo.out` for entrances; `none` for scrubbed scroll; `power2.inOut` for on-screen moves.
- `scrub: true` (instant) feels mechanical - use `scrub: 0.5-1` for smoothing.
- Pin sparingly: one or two pinned sequences per page. Long pins on mobile feel like the page is broken.
- Always build reduced-motion and mobile variants with `gsap.matchMedia()`.

## Gotchas
- Always use `useGSAP` (or `gsap.context`) in React so StrictMode double-invocation and unmounts are cleaned up.
- Call `ScrollTrigger.refresh()` after layout-changing content (images, fonts) loads if positions are off; set image dimensions to avoid it.
- ScrollSmoother hijacks scrolling - accessibility and native feel cost; avoid in apps, use only on expressive marketing sites.
- Don't animate the same property with GSAP and CSS transitions simultaneously (remove `transition-*` classes on GSAP targets).
- In Next.js, `gsap` must run client-side; markup is still server-rendered.

Docs: https://gsap.com/docs/v3 - React guide: https://gsap.com/resources/React
