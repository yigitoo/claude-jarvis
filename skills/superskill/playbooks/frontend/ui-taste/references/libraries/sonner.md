# Sonner

`emilkowalski/sonner` - the opinionated toast component for React. **v2.0**. MIT. Used by shadcn's Radix and React Aria bases (Base UI projects use shadcn's Base UI `toast` instead).

## Install
```bash
npx shadcn@latest add sonner     # themed wrapper in components/ui/sonner.tsx
# or: npm i sonner
```
```tsx
// once, at the root
import { Toaster } from "@/components/ui/sonner"
<Toaster position="bottom-right" />

// anywhere (client side)
import { toast } from "sonner"
toast("Event created", { description: "Monday, Jan 3 at 6:00pm" })
toast.success("Saved")
toast.error("Couldn't save", { action: { label: "Retry", onClick: retry } })
toast.promise(save(), { loading: "Saving...", success: "Saved", error: "Failed to save" })
toast("Deleted 3 files", { action: { label: "Undo", onClick: undo } })
```

Useful `Toaster` props: `position`, `expand`, `visibleToasts`, `richColors`, `closeButton`, `invert`, `offset`, `mobileOffset`, `swipeDirections`, `theme`, `toastOptions` (unstyled + classNames for full custom styling).

## Taste rules
- Toasts are for **results of actions the user just took** and for background events. Not for validation errors (inline), not for critical decisions (dialog).
- Short: title <= ~6 words, optional one-line description. No emoji confetti.
- Undo > confirm: for reversible destructive actions, act immediately and offer "Undo" in the toast.
- `toast.promise` for async actions instead of a loading toast + a second toast.
- One position app-wide (bottom-right desktop is the calm default; top-center for mobile-first apps).
- `richColors` only if the brand's palette supports it; otherwise rely on the icon for status.
- Don't stack more than 3 visible.

## Gotchas
- `toast()` must run on the client; calling it in a server action needs a client wrapper reacting to the result.
- Mount exactly one `<Toaster />` (e.g., in a providers component); multiple ones duplicate toasts unless you use `id`s.
- The shadcn wrapper reads `next-themes`; keep it in sync with your theme provider.

Official agent skill: `npx skills add https://github.com/emilkowalski/skills --skill ask-sonner`. Docs: https://sonner.emilkowal.ski
