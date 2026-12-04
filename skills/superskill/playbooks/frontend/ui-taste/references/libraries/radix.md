# Radix Primitives (and its siblings Base UI and React Aria)

`radix-ui/primitives` - unstyled, accessible behavior components: Accordion, AlertDialog, Avatar, Checkbox, Collapsible, ContextMenu, Dialog, DropdownMenu, Form, HoverCard, Menubar, NavigationMenu, OneTimePasswordField, PasswordToggleField, Popover, Progress, RadioGroup, ScrollArea, Select, Separator, Slider, Slot, Switch, Tabs, Toast, Toggle, ToggleGroup, Toolbar, Tooltip, plus utilities (Portal, VisuallyHidden, DismissableLayer, FocusScope...).

## Role
L1. You rarely use Radix directly: shadcn's Radix base wraps it. Use it directly when building a design system from scratch or a component shadcn doesn't style.

## Install
```bash
npm i radix-ui              # unified package (preferred)
import { Dialog, Popover, Slot } from "radix-ui"
# legacy per-package installs (@radix-ui/react-dialog) still work
```

## Patterns
```tsx
<Dialog.Root>
  <Dialog.Trigger asChild><Button>Open</Button></Dialog.Trigger>
  <Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
    <Dialog.Content>...<Dialog.Title /> <Dialog.Description /></Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
```
- Style states with data attributes: `data-[state=open]`, `data-[side=top]`, `data-[highlighted]`, `data-[disabled]`.
- Transform origins: `origin-(--radix-popover-content-transform-origin)` (and the matching dropdown/tooltip/select variables).
- Animate exit with CSS (`data-[state=closed]:animate-out`) or with Motion via `forceMount` + `AnimatePresence` - or let **Animate UI** do it (`@animate-ui/react/primitives/radix-ui`).

## Base UI (shadcn default) - differences you'll hit
- `npm i @base-ui/react`; import per part: `import { Dialog } from "@base-ui/react/dialog"`.
- Composition uses `render={<Button />}` instead of `asChild`.
- Transitions via `data-starting-style` / `data-ending-style` attributes; origin variable `--transform-origin`; heights via CSS variables (e.g. accordion panel height).
- Has components Radix lacks (Drawer, NumberField, Meter, Combobox/Autocomplete, PreviewCard).
- Migrating Radix -> Base UI: shadcn ships a `migrate-radix-to-base` agent skill, but its own advice is *don't migrate a working app*. (`npx shadcn@latest migrate radix` is different: it moves `@radix-ui/react-*` imports to the unified `radix-ui` package.)

## React Aria (`--base aria`)
Adobe's hooks/components with the deepest i18n and a11y (date pickers, number formatting, RTL). States via `data-entering` / `data-exiting` / render props.

## Taste/a11y rules
- Never remove focus rings; style them (`focus-visible:ring-2 ring-ring`).
- Keep the Title/Description parts; hide visually instead of deleting.
- Don't fight the portal: no manual `z-index` wars.
- Keep keyboard behavior intact when restyling (roving focus, typeahead, Escape).
