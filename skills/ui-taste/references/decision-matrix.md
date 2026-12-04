# Decision matrix

How to pick between the 13 libraries - and, before that, the visual direction. Start at the top of each table and stop at the first row that fits.

## 0. Visual direction (pick before any library)

Libraries do not decide how a product looks; the direction does. Pick one per surface from `design-system.md` section 9 and write the 5-line brief (SKILL.md section 6).

| Signal | Direction | Allowed L5 | Not |
|---|---|---|---|
| Daily-use app, data, tables, admin | **A Tool / Utility** | Animate UI (subtle), Motion Primitives `animated-number`, `transition-panel` | Magic UI marketing effects, React Bits, glass, gradients |
| Docs, blog, long-form, changelog | **B Editorial** | Almost none; Motion Primitives `text-effect` once at most | Scroll-fade on paragraphs, shader backgrounds |
| Consumer app, onboarding, lifestyle | **C Warm Consumer** | Animate UI, Motion Primitives, one Magic UI moment (success, marquee of real logos) | Neon glow, dev-tool mono everywhere |
| Developer tool, API, infra, OSS site | **D Technical / Dev** | Magic UI `dot-pattern`/`grid-pattern` once, terminal/typing demo once | Purple gradients, 3D blobs, sparkles |
| "Make it professional" with no other context | **A** for app, **A or D** for marketing | One hero effect at most | Anything in `anti-slop.md` |

The project's existing design system beats this table.

## 1. Primitive base (pick once per project, never mix)

| Situation | Base | Why |
|---|---|---|
| New project, no constraints | **Base UI** (`npx shadcn@latest init`) | shadcn's default since July 2026; actively developed by the Radix/MUI authors; `render` prop API |
| Existing project on Radix | **Radix** (keep it) | "The worst thing you can do for a production app is switch component libraries." Radix stays fully supported |
| Heavy i18n, complex date/number inputs, strict ARIA needs | **React Aria** (`--base aria`) | Adobe's a11y + internationalization depth |
| Need coss particles / Cal.com-style app components | **Base UI** + `@coss/*` | coss ui is built on Base UI |
| Need Origin UI's 600+ legacy compositions | **Radix** + Origin legacy registry | Legacy Origin is Radix-based |

API difference you will hit every day: Radix composes custom triggers with `asChild`; Base UI uses `render={<Element />}`. Check the base before writing a trigger.

## 2. Motion engine

| Need | Pick | Notes |
|---|---|---|
| Hover, focus, color, simple state | **CSS** (`transition-*`, `data-[state]` variants) | Zero JS. Always the first try |
| Element entering the DOM without JS | **CSS `@starting-style`** | Modern browsers; pair with `transition-behavior: allow-discrete` for `display` |
| List items added/removed/sorted, accordion height, "just make it smooth" | **AutoAnimate** | One hook, ~3 KB, zero config. Not for choreography |
| Enter/exit (`AnimatePresence`), layout + shared elements (`layout`, `layoutId`), gestures (drag, press, pinch), springs, scroll-linked values | **Motion** | React default. Hardware-accelerated where possible |
| Page/route transitions in React 19.3+ | **Motion `AnimateView`** (`motion/react-animate-view`) or native View Transitions | Built on React's `ViewTransition` |
| Long sequenced timelines, scroll pinning/scrubbing, SVG morph/draw, text splitting, physics, inertia | **GSAP** + plugins via `@gsap/react` | All plugins (ScrollTrigger, SplitText, MorphSVG, Flip, Draggable, ScrollSmoother...) are free incl. commercial |
| Canvas/WebGL/3D | React Bits component (ogl/three) or GSAP/Motion driving uniforms (`motion/three`) | Lazy-load; never above-the-fold critical path |

**Mixing rule:** one general engine per surface. Motion + GSAP in the same app is acceptable only when GSAP is isolated to scroll-storytelling sections (marketing pages) and Motion handles app UI. Never animate the same element with both.

## 3. Ready-made animated components (L5)

| Library | Character | Best for | Avoid for |
|---|---|---|---|
| **Animate UI** | Coherent springy system that animates *primitives* | Making a whole shadcn app feel alive consistently (dialogs, menus, tabs, accordions, switches) | One-off marketing effects |
| **Motion Primitives** | Minimal, tasteful, product-grade | Text effects (`text-effect`, `text-morph`, `text-loop`, `text-shimmer`), `animated-number`, `sliding-number`, `morphing-dialog`, `morphing-popover`, `magnetic`, `tilt`, `infinite-slider`, `transition-panel`, `animated-background`, `in-view`, `progressive-blur` | Big statement visuals |
| **Magic UI** | Marketing/landing polish | `marquee`, `bento-grid`, `border-beam`, `shine-border`, `magic-card`, `number-ticker`, `animated-beam`, `globe`, `dock`, `blur-fade`, shimmer/rainbow buttons, device mockups (`safari`, `iphone`, `android`), patterns (`dot-pattern`, `grid-pattern`, `flickering-grid`) | Dense app UI |
| **React Bits** | Expressive, experimental, WebGL-heavy | Hero backgrounds (`Aurora`, `Silk`, `Galaxy`, `Iridescence`, `LiquidEther`, `Threads`), text (`SplitText`, `BlurText`, `ShinyText`, `DecryptedText`, `ScrollReveal`), galleries (`CircularGallery`, `DomeGallery`), cursors, micro-interactions (`Micro/*`) | App surfaces, forms, accessibility-critical paths; more than one per page |

Overlap tie-breakers (same effect in several libraries):
- **Marquee / infinite logo rail**: Magic UI `marquee` (CSS, pauses on hover) > Motion Primitives `infinite-slider` (Motion, speed-on-hover) > React Bits `LogoLoop`.
- **Text reveal**: Motion Primitives `text-effect` (presets, per word/char, light) > Magic UI `text-animate` > React Bits `SplitText` (GSAP-based; heavier).
- **Number counter**: Motion Primitives `animated-number`/`sliding-number` (spring) > Magic UI `number-ticker` > React Bits `CountUp`.
- **Dock**: Magic UI `dock` (simple) vs Motion Primitives `dock` (spring magnification) vs React Bits `Dock`. Pick the one matching the project's engine.
- **Progressive blur / scroll progress**: Motion Primitives and Magic UI both ship them; prefer the library already installed.
- **Spotlight / glow card**: Magic UI `magic-card` for grids; React Bits `SpotlightCard` for a single feature.

Prefer the library whose dependencies the project already has (Motion vs GSAP vs ogl/three) - check the registry item's `dependencies` with `npx shadcn@latest view <item>` before adding.

## 4. Interaction specialists (L3)

| Pattern | Pick | Notes |
|---|---|---|
| Toasts | Base UI projects: shadcn `toast` (`toast.add()`); Radix / React Aria: **Sonner** (`toast()`) | Sonner: one `<Toaster />` at root, `toast.promise` for async, `richColors` only if brand allows |
| Bottom sheet, mobile actions, snap points | Base UI: shadcn `drawer` (Base UI Drawer); Radix: shadcn `drawer` (**Vaul**) | Vaul is feature-complete but *unmaintained* - acceptable in Radix projects, don't start new architectures on it |
| Desktop side panel | shadcn `sheet` | Drawer = touch/gesture; Sheet = desktop panel |
| Command palette, global search, combobox with fuzzy filter | **cmdk** (shadcn `command`, `CommandDialog`) | Use `keywords` for aliases, `shouldFilter={false}` for server search |
| Responsive "dialog on desktop, drawer on mobile" | shadcn `dialog` + `drawer` switched by a media-query hook | Same content component inside both |

## 5. Escalation ladder (use the first rung that works)

1. Existing component in the project
2. shadcn/ui component (`npx shadcn@latest search` / `docs`)
3. Community registry item (`@coss`, `@magicui`, `@motion-primitives`, `@animate-ui`, `@react-bits`)
4. Primitive (Base UI/Radix/React Aria) + project styles
5. Motion/GSAP hand-written with the tokens in `motion-principles.md`
6. Fully custom - only with a written reason
