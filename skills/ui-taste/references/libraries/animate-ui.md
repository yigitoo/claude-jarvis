# Animate UI

`animate-ui/animate-ui` (by imskyleen) - **animated drop-in primitives** for Radix UI, Base UI and React Aria (and reka-ui for Vue), built on Motion. Packages: `@animate-ui/react` **v2.4**, `@animate-ui/cli` v2.4. Needs `motion` v14.

## Why it's different
Other L5 libraries give you *effects*. Animate UI animates the **primitives your components are built on**, with exactly the same API - swap the import and your whole shadcn app gets coherent, spring-based motion (dialogs, popovers, menus, tabs, accordions, switches, drawers, OTP, questionnaire...).

## Use for
- "Make my shadcn app feel alive / premium" across the board.
- A consistent motion language (shared tokens) instead of per-component ad-hoc values.
- Global pace control (`AnimateUIProvider tempo`).
- Animated icons (Lucide/Hugeicons sets, ~400 each), buttons, counters, backgrounds, page transitions from its registry.

## Install & use
```bash
npm i @animate-ui/react motion
npx @animate-ui/cli@latest animate dialog --dry-run     # preview
npx @animate-ui/cli@latest animate all --exclude sidebar,calendar
```
The CLI reads `components.json`, swaps primitive imports in `components/ui/*` and removes the CSS animation classes Motion replaces. It is idempotent.

Hand-built components - swap the import:
```tsx
import { Dialog } from "radix-ui"                                      // before
import { Dialog } from "@animate-ui/react/primitives/radix-ui"         // after
import { Dialog } from "@base-ui/react/dialog"                         // before
import { Dialog } from "@animate-ui/react/primitives/base-ui/dialog"   // after
import { Popover } from "react-aria-components"                        // before
import { Popover } from "@animate-ui/react/primitives/react-aria"      // after
```
After a manual swap, remove the component's own CSS enter/exit classes (`animate-in/out`, `fade-*`, `zoom-*`, `slide-*`, Base UI `data-starting-style:*`, React Aria `data-entering:*`) so they don't run on top of Motion.

Registry items: `npx shadcn@latest add @animate-ui/<item>` - e.g. `icons-lucide-<name>`, `buttons-<name>`, `backgrounds-<name>`, `components-page-transition`.

## Taste notes
- Its motion is "springy but coherent"; if a brand wants calmer, lower `tempo` is not the answer (that's speed) - reduce the scope instead (animate overlays only, not toggles).
- Command palette / ⌘K: keep it near-instant even with Animate UI.
- Its official skill (in the repo's `skills/animate-ui`) has detailed tokens, recipes and an audit flow - install it when Animate UI is the chosen path.

## Gotchas
- Tailwind v3 projects: centered modals using `-translate-x-1/2 -translate-y-1/2` fight Motion's transform; the CLI recenters with `inset-0 m-auto h-fit`.
- Client components only.
- **License: MIT + Commons Clause** - free to use in commercial products, but you may not sell or redistribute the components themselves (e.g. a paid UI kit). See `../licensing.md`.

Docs: https://animate-ui.com/docs
