# Motion Primitives

`ibelick/motion-primitives` (by Julien Thibeaut) - small, tasteful Motion + Tailwind components for product and marketing UI. MIT. In beta; APIs may change.

## Catalog (core)
| Group | Components |
|---|---|
| Text | `text-effect` (presets: `blur`, `fade-in-blur`, `scale`, `fade`, `slide`; `per`: word/char/line), `text-morph`, `text-loop`, `text-roll`, `text-scramble`, `text-shimmer`, `text-shimmer-wave`, `spinning-text` |
| Numbers | `animated-number` (spring), `sliding-number` (odometer) |
| Surfaces & overlays | `morphing-dialog` (card -> dialog shared-element), `morphing-popover`, `dialog`, `disclosure`, `accordion`, `transition-panel` |
| Layout & groups | `animated-background` (hover/active pill that glides), `animated-group` (staggered presets), `in-view`, `carousel`, `infinite-slider`, `dock`, `toolbar-dynamic`, `toolbar-expandable` |
| Pointer | `magnetic`, `tilt`, `cursor`, `spotlight`, `glow-effect` |
| Decoration | `border-trail`, `progressive-blur`, `scroll-progress`, `image-comparison` |

## Install
```bash
npx shadcn@latest add @motion-primitives/text-effect
# or by URL: npx shadcn@latest add "https://motion-primitives.com/c/text-effect.json"
```
Items are `registry:ui`, so the CLI writes them to your `ui` alias (e.g. `components/ui/text-effect.tsx`); the docs' examples import from `components/motion-primitives/` - adjust imports to wherever the file landed. Depends on `motion`.

## Best picks
- **Hero headline**: `text-effect` with `preset="fade-in-blur"` `per="word"` - one line, once.
- **Pricing toggle / segmented nav**: `animated-background` for the gliding pill.
- **Metrics**: `animated-number` or `sliding-number` with `tabular-nums`.
- **Gallery -> detail**: `morphing-dialog` (shared-element continuity done right).
- **Logo rail**: `infinite-slider` with `speedOnHover` slowing on hover.
- **Section reveals**: `in-view` / `animated-group` - with restraint.

## Taste notes
- These are already restrained; the risk is stacking them. One text effect per viewport.
- `magnetic` and `tilt` belong on 1-3 hero elements, never on every card.
- `text-scramble`/`text-shimmer` read as "AI loading" - use for loading/thinking states, not headlines.

## Gotchas
- Components don't check reduced motion themselves - make sure the app is wrapped in `<MotionConfig reducedMotion="user">`.
- All are client components.

Docs: https://motion-primitives.com/docs
