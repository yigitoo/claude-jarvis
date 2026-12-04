# Magic UI

`magicuidesign/magicui` - "UI library for design engineers": ~80 free animated components (plus templates) built with React, TypeScript, Tailwind and Motion. MIT. The go-to for **marketing and landing pages**.

## Catalog by job
| Job | Components |
|---|---|
| Social proof | `marquee` (`pauseOnHover`, `reverse`, `vertical`), `avatar-circles`, `tweet-card`, `client-tweet-card` |
| Feature sections | `bento-grid`, `magic-card` (spotlight on hover), `animated-beam` (integration diagrams), `orbiting-circles`, `file-tree`, `code-comparison`, `terminal` |
| Borders & highlight | `border-beam`, `shine-border`, `neon-gradient-card`, `backlight`, `highlighter`, `glare-hover` |
| Text | `text-animate` (`by`, `animation`, `startOnView`, `once`), `blur-fade`, `word-rotate`, `typing-animation`, `hyper-text`, `morphing-text`, `number-ticker`, `aurora-text`, `animated-gradient-text`, `animated-shiny-text`, `sparkles-text`, `line-shadow-text`, `kinetic-text`, `text-reveal` (scroll), `video-text`, `comic-text`, `spinning-text`, `text-3d-flip` |
| CTAs | `shimmer-button`, `shiny-button`, `rainbow-button`, `pulsating-button`, `ripple-button`, `interactive-hover-button`, `animated-subscribe-button` |
| Backgrounds & patterns | `dot-pattern`, `grid-pattern`, `animated-grid-pattern`, `interactive-grid-pattern`, `flickering-grid`, `retro-grid`, `striped-pattern`, `hexagon-pattern`, `ripple`, `particles`, `meteors`, `light-rays`, `warp-background`, `noise-texture`, `dither`, `glyph-matrix` |
| Showcase | `globe`, `dotted-map`, `icon-cloud`, `safari`, `iphone`, `android`, `hero-video-dialog`, `lens`, `pixel-image` |
| Navigation & UX | `dock`, `scroll-progress`, `scroll-based-velocity`, `progressive-blur`, `animated-list`, `animated-theme-toggler`, `smooth-cursor`, `pointer`, `cool-mode`, `confetti` |

## Install
```bash
npx shadcn@latest add @magicui/marquee @magicui/bento-grid
npx shadcn@latest search @magicui -q "text"
```

## Landing-page formula that doesn't look templated
- Hero: strong headline (plain or `text-animate` once) + one visual (`safari` mockup with a real screenshot **or** `globe` **or** a pattern), subtle `dot-pattern`/`grid-pattern` with a radial mask.
- Social proof: one `marquee` of logos (grayscale, `pauseOnHover`).
- Features: `bento-grid` with real product UI inside cells; at most one `border-beam`.
- Numbers: `number-ticker` with `tabular-nums`.
- CTA: one special button (`shimmer-button` or `rainbow-button`), the rest are normal `Button`s.

## Taste rules
- Patterns at low contrast and masked (`[mask-image:radial-gradient(...)]`), never full-strength.
- Pick **one** border effect and **one** text effect family for the whole page.
- `meteors`, `particles`, `confetti`, `cool-mode` are delight-tier: rare moments only.

## Gotchas
- Some components add CSS keyframes/variables to your global CSS on install - keep them; check diffs.
- `globe`, `icon-cloud`, `particles` are canvas/WebGL-ish: lazy-load below the fold.
- Only a handful of components handle reduced motion themselves; for the rest rely on `MotionConfig` / `motion-reduce:` classes.

Official skill: `skills/magic-ui` in the repo. Docs: https://magicui.design/docs
