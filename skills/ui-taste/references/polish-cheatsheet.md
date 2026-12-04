# Polish and performance cheatsheet

Part of `ui-taste`. Load during the polish pass or a quick review: one-line fixes for the small problems that make UI feel unfinished or janky.

## UI

| Problem | Solution |
|---|---|
| Old timestamps read "340 days ago" | Switch to an absolute date after a week |
| Numbers jitter when they change | `font-variant-numeric: tabular-nums` |
| Large headings look off | Tighter tracking, e.g. `-0.02em` |
| Body text looks awkward | Cap the line at about 65 characters: `max-width: 65ch` |
| Button feels unresponsive | `transform: scale(0.97)` on `:active` |
| Avatar squished into an oval | `flex-shrink: 0` on the avatar |
| Gradient fade has a visible edge | Use an eased gradient: extra color stops along an ease curve |
| Transition still feels off | Add `filter: blur(2px)` during the transition to bridge the two states |
| Dropdown feels sluggish | `ease-out` under 300 ms, never `ease-in` |
| Popover grows from the wrong spot | `transform-origin` at the trigger (modals stay centered) |
| Count reads "1 members" | Pluralize with `Intl.PluralRules` |

## Performance

| Problem | Solution |
|---|---|
| Animation stutters | Animate `transform`/`opacity`, not `width`/`top` |
| Long list scrolls slowly | Virtualize - render only what is visible |
| Blur causes perf issues | Keep animated `blur()` under 20px |
| Motion's `x`/`y` drops frames | Upgrade to `motion` 14.2+, or use a `transform` string |
| Random properties animate | Never `transition: all`; list exact properties |
| React re-renders every frame | Write to `ref.current.style` or a motion value, not state |
| Element shifts 1px as motion starts | `will-change: transform` (only once you see the shift) |

For depth: `animation-performance` (frame drops), `fix-layout-shift` (content that jumps), `design-engineering` (interaction details).

Adapted from emilkowalski/skills `ui-cheatsheet.md` and `performance-cheatsheet.md` (MIT).
