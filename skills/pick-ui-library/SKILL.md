---
name: pick-ui-library
description: Use when a frontend task needs a dependency outside the component system - OTP inputs, number animation, charts, drag and drop, virtualization, state management, className utilities, theming, OG images, syntax highlighting - or when about to hand-roll something a library solves.
---

# Picking the right library

## Overview

A lookup skill: match the task to one well-maintained library instead of hand-rolling it or installing an abandoned package. Recommend one, say what it is for in a sentence, and wire it up if that is part of the request.

**Scope split with `ui-taste`:** components and primitives (dialogs, menus, selects, popovers), toasts, drawers and sheets, command menus, general animation engines and animated component registries are decided by `ui-taste`'s decision matrix, which follows the project's primitive base (Base UI, Radix or React Aria). This skill covers everything else in the list below. If both seem to apply, `ui-taste` wins.

## How to use this

1. **Identify the task**, not the library the user named. "I need to show a dropdown" is a primitives task (`ui-taste`), even if they asked about something else.
2. **Check what is already installed.** Read `package.json` first. If the project already uses a listed library, use it. If it uses a competitor (e.g. react-window instead of Virtuoso), mention the alternative but do not churn the dependency unless asked.
3. **Recommend one library.** Do not present a menu when the list has a clear answer.
4. **Not covered by the list?** Say so explicitly, then recommend from current knowledge, checking that the package is maintained (recent releases, open-issue activity) and its license fits.
5. **Still ambiguous** (for example "a chart" with no word on whether data streams in live)? Ask the user one short question before installing anything.

## The list

### Inputs and tools

| Task | Library |
| --- | --- |
| One-time password / verification code inputs | [input-otp](https://input-otp.rodz.dev) |
| Customizable GUIs / tweak panels for tuning values | [Leva](https://github.com/pmndrs/leva) |

### Motion and visuals (beyond the motion engine)

| Task | Library |
| --- | --- |
| Animating numbers (counters, prices, stats) | [NumberFlow](https://number-flow.barvian.me) |
| Animated text components | [torph](https://torph.lochie.me/) |
| 3D globes | [Cobe](https://cobe.vercel.app) |
| Dynamic OG images (HTML/CSS -> SVG) | [Satori](https://github.com/vercel/satori) |
| Syntax highlighting | [shiki](https://shiki.style) |

A simple hover or fade needs no library at all - plain CSS transitions are the right tool. Springs, layout and exit animations use the motion engine `ui-taste` picks.

### Charts

| Task | Library |
| --- | --- |
| Real-time / streaming charts | [Liveline](https://github.com/benjitaylor/liveline) |
| General charts (static or interactive dashboards) | [recharts](https://recharts.org) |

The split: if data points arrive live and the chart scrolls with time, use Liveline. Everything else is recharts.

### Interaction & performance

| Task | Library |
| --- | --- |
| Drag and drop | [dnd kit](https://dndkit.com) |
| Virtualization (long lists, large tables) | [Virtuoso](https://virtuoso.dev) |

### State & styling

| Task | Library |
| --- | --- |
| Client state shared across components (server data belongs in the data layer; see `frontend-architecture`) | [zustand](https://zustand.docs.pmnd.rs) |
| Constructing `className` strings conditionally | [clsx](https://github.com/lukeed/clsx) |
| Type-safe, variant-driven styling for Tailwind | [cva](https://cva.style) |
| Theme switching / dark mode (no flash on load) | [next-themes](https://github.com/pacocoursey/next-themes) |

The styling split: clsx for ad-hoc conditional classes; cva when a component has real variants (size, intent, state) that deserve a typed API. They compose - cva uses clsx-style inputs internally.

## Common mismatches to catch

- **Toasts, dropdowns or dialogs built by hand** -> the component system `ui-taste` picks (Sonner or the base's toast; Base UI / Radix primitives), which handle focus, dismissal and accessibility.
- **Animating a number by re-rendering text** -> NumberFlow handles digit transitions properly.
- **Rendering a 1,000+ row list directly** -> Virtuoso before reaching for pagination hacks.
- **A `useState`-per-component web of props for shared state** -> zustand.
- **Template-literal className ternaries three conditions deep** -> clsx (or cva if it's variant-shaped).

## Integration

- Before: `ui-taste` owns the primitive base, component system, toasts, drawers, command menus and motion engines (its decision matrix wins on overlap; never add a second primitive library).
- Siblings: `frontend-architecture` (state and data), `choosing-a-stack`.

Adapted from emilkowalski/skills `pick-ui-library` (MIT); see `NOTICE.md` in the repository.
