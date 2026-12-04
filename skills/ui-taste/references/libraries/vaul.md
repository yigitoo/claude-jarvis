# Vaul

`emilkowalski/vaul` - drawer (bottom sheet) component for React, built on Radix Dialog. **v1.1.2**. MIT.

> **Status: unmaintained.** The author states the repo is unmaintained (a hobby project with no active development). It still works well and powers shadcn's **Radix** `drawer`. For **Base UI** projects, shadcn's `drawer` uses Base UI's own Drawer - prefer that for new architecture.

## Use for
Mobile bottom sheets, action sheets, filters on mobile, "responsive dialog" (Dialog on desktop, Drawer on mobile), snap-point sheets (maps, music players).

## Install
```bash
npx shadcn@latest add drawer     # on a Radix project this pulls in vaul
```
```tsx
import { Drawer } from "vaul"

<Drawer.Root shouldScaleBackground snapPoints={["148px", "355px", 1]} activeSnapPoint={snap} setActiveSnapPoint={setSnap}>
  <Drawer.Trigger asChild><Button>Open</Button></Drawer.Trigger>
  <Drawer.Portal>
    <Drawer.Overlay className="fixed inset-0 bg-black/40" />
    <Drawer.Content className="fixed inset-x-0 bottom-0 rounded-t-xl bg-background">
      <Drawer.Handle />
      <Drawer.Title>Filters</Drawer.Title>
      ...
    </Drawer.Content>
  </Drawer.Portal>
</Drawer.Root>
```
Props worth knowing: `direction` (`bottom|top|left|right`), `snapPoints`, `fadeFromIndex`, `dismissible`, `modal`, `nested` (`Drawer.NestedRoot`), `handleOnly`, `shouldScaleBackground` + `setBackgroundColorOnScale`, `repositionInputs`.

## Taste rules
- Bottom drawers for touch; side `Sheet` for desktop panels. Don't use a drawer as a desktop modal.
- `shouldScaleBackground` (needs `[vaul-drawer-wrapper]` on the app wrapper) gives the iOS depth effect - use it in mobile-first apps, skip in dense desktop tools.
- Snap points: 2-3 max, and the content must be useful at each one.
- Keep a visible handle; drag-to-dismiss must also have a close button/Escape for accessibility.

## Gotchas
- Inputs inside drawers on iOS: keep `repositionInputs` (default) so the keyboard doesn't cover them.
- Scrollable content inside: put `overflow-y-auto` on an inner element, not on `Drawer.Content`.
- Because it's unmaintained, pin the version and don't expect fixes for new React/browser edge cases.

Docs: https://vaul.emilkowal.ski
