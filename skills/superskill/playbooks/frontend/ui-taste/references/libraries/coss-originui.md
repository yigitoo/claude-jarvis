# coss ui (formerly Origin UI)

`origin-space/originui` - Origin UI was acquired by Cal.com and became **coss.com/ui**, Cal.com's official design system. The repo now holds:

| Product | Base | Status | Install |
|---|---|---|---|
| **coss ui** (`apps/ui`) | **Base UI** | Active | `npx shadcn@latest add @coss/<component>` |
| **coss particles** | coss ui | Active - composed, ready-made patterns | via `@coss` registry (see coss.com/ui/particles) |
| **Origin UI legacy** (`apps/origin`) | **Radix** | Preserved snapshot, limited maintenance | `npx shadcn@latest add https://coss.com/origin/r/comp-XX.json` |

## coss ui components
accordion, alert, alert-dialog, autocomplete, avatar, badge, breadcrumb, button, calendar, card, checkbox, checkbox-group, collapsible, combobox, command, composer, context-menu, dialog, drawer, empty, field, fieldset, form, frame, group, input, input-group, kbd, label, menu, meter, number-field, otp-field, pagination, popover, preview-card, progress, radio-group, scroll-area, segmented-control, select, separator, sheet, sidebar, skeleton, slider, spinner, switch, table, tabs, textarea, toast, toggle, toggle-group, toolbar, tooltip (+ chat components).

## When to use
- Base UI projects that want a more polished, product-grade (Cal.com-style) look than stock shadcn, or components shadcn doesn't have (`segmented-control`, `number-field`, `meter`, `autocomplete`, `composer`, `frame`).
- Origin legacy: Radix projects needing ready-made compositions - inputs with addons, steppers, timelines, file upload, tables with filters, event calendars, sliders, notifications. 600+ numbered `comp-XX` items; browse https://coss.com/origin.

## When to avoid
- Don't install coss (Base UI) components into a Radix project or Origin legacy (Radix) items into a Base UI project - you'd ship two primitive libraries.
- Don't mix coss and shadcn versions of the same component in one project; pick one per component name (they install to the same `components/ui/<name>.tsx`).

## Taste notes
- coss leans calm and dense - good defaults for tool/product registers.
- Origin legacy items are *examples*: after installing, rename `comp-123.tsx` to a meaningful name and adapt copy, spacing and tokens to the project.

Docs: https://coss.com/ui/docs - legacy: https://coss.com/origin
