# Stack setup

Always use the project's package runner. Examples use npm/npx; substitute `pnpm dlx`, `bunx --bun`, or `yarn dlx` based on the lockfile.

## 1. New project (recommended default stack)

```bash
# Next.js (App Router) - or use: npx shadcn@latest create
npx create-next-app@latest my-app --ts --tailwind --eslint --app --src-dir
cd my-app
npx shadcn@latest init                 # Base UI by default
# npx shadcn@latest init -b radix      # Radix instead
# npx shadcn@latest init --base aria   # React Aria instead

npm i motion                           # React motion engine
npx shadcn@latest add button card dialog drawer command input field sonner skeleton empty
```

Vite / React Router / TanStack Start / Astro / Laravel: `npx shadcn@latest init` detects the framework; see https://ui.shadcn.com/docs/installation.

Tailwind v4 is the default for new projects (`@import "tailwindcss";` in CSS, no `tailwind.config.js`). Detect v3 by a `tailwind.config.*` file + `tailwindcss@3` in `package.json`.

## 2. Registries

Namespaced registries listed in the public shadcn registry directory are resolved **automatically**: running `npx shadcn@latest add @magicui/marquee` adds `@magicui` to `components.json` on first use. You can still declare them explicitly (useful for reviews and CI):

```json
{
  "registries": {
    "@magicui": "https://magicui.design/r/{name}",
    "@motion-primitives": "https://motion-primitives.com/c/{name}.json",
    "@react-bits": "https://reactbits.dev/r/{name}.json",
    "@animate-ui": "https://animate-ui.com/r/{name}.json",
    "@coss": "https://coss.com/ui/r/{name}.json"
  }
}
```

`scripts/setup-registries.mjs` merges these into an existing `components.json` without touching other keys (`--dry-run` to preview).

Origin UI legacy (Radix-based, 600+ `comp-XX` compositions) is not a namespace; install by URL:

```bash
npx shadcn@latest add https://coss.com/origin/r/comp-01.json
```

Useful CLI verbs:

```bash
npx shadcn@latest search @magicui -q "border"     # find items
npx shadcn@latest view @motion-primitives/text-effect   # inspect files + dependencies before adding
npx shadcn@latest docs dialog                     # docs + examples for a component
npx shadcn@latest add dialog --dry-run            # preview changes
npx shadcn@latest info --json                     # project config (base, aliases, installed)
npx shadcn@latest add owner/repo/item             # install from any public GitHub registry
```

## 3. Library installs (when not pulled in by a registry item)

| Library | Install | Import |
|---|---|---|
| Motion | `npm i motion` | `import { motion, AnimatePresence } from "motion/react"` |
| Motion (RSC-friendly) | same | `import * as motion from "motion/react-client"` in server components |
| GSAP | `npm i gsap @gsap/react` | `import gsap from "gsap"; import { useGSAP } from "@gsap/react"; import { ScrollTrigger } from "gsap/ScrollTrigger"` |
| AutoAnimate | `npm i @formkit/auto-animate` | `import { useAutoAnimate } from "@formkit/auto-animate/react"` |
| Animate UI | `npm i @animate-ui/react motion` | `@animate-ui/react/primitives/{radix-ui,base-ui,react-aria}` |
| Sonner | `npm i sonner` | `import { Toaster, toast } from "sonner"` |
| Vaul | `npm i vaul` | `import { Drawer } from "vaul"` |
| cmdk | `npm i cmdk` | `import { Command } from "cmdk"` |
| Radix | `npm i radix-ui` | `import { Dialog } from "radix-ui"` (unified package) |
| Base UI | `npm i @base-ui/react` | `import { Dialog } from "@base-ui/react/dialog"` |

## 4. Server/client boundaries (Next.js App Router)

- Any file that uses Motion hooks/components, GSAP, AutoAnimate, Sonner's `toast()`, Vaul or cmdk needs `"use client"`.
- Keep pages as server components; extract the animated part into a small client component and pass server data as props.
- Content that animates in on mount is hidden in server HTML until hydration - fine for below-the-fold and decoration, bad for the main headline/LCP element. For the hero headline, animate a non-critical property or use CSS keyframes that run without JS.
- Don't read `window.matchMedia` or `useReducedMotion()` during render to change markup - it causes hydration mismatches. Change animation values, not DOM structure.
- WebGL components (React Bits backgrounds using `ogl`/`three`): `const Aurora = dynamic(() => import("@/components/Aurora"), { ssr: false })`.

## 5. Global wrappers (add once, at the root)

```tsx
// app/providers.tsx
"use client"
import { MotionConfig } from "motion/react"
import { Toaster } from "@/components/ui/sonner" // or the Base UI toast provider

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toaster />
    </MotionConfig>
  )
}
```

GSAP: register plugins once in a client module (`gsap.registerPlugin(useGSAP, ScrollTrigger)`), not in every component.

Animate UI global pace: wrap with `AnimateUIProvider` from `@animate-ui/react/provider` and set `tempo` (0.5-2).

## 6. Utility conventions

- `cn()` now comes from the `cn` package in new shadcn projects (`import { cn } from "cn"`); older projects use `@/lib/utils` (`clsx` + `tailwind-merge`). Use whatever the project has; `npx shadcn@latest migrate cn` converts.
- Icons: the project's `iconLibrary` in `components.json` (lucide by default). Don't add a second icon family.
