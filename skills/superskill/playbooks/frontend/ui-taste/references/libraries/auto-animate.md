# AutoAnimate

`formkit/auto-animate` - zero-config animations for a parent's direct children being added, removed or moved. Current: **v0.11**. Works in React, Vue, Svelte, Solid, Angular, Preact, Qwik, Nuxt, Marko and vanilla JS.

## Use for
Todo lists, filters, sortable results, notification stacks, form fields appearing, accordion-like show/hide - when you want "smooth" without designing the motion.

## Avoid for
Choreographed sequences, shared-element transitions, gestures, anything that needs exact timing per item (use Motion). Very large lists (hundreds of rows) - animate the container's changes another way or not at all.

## Install & use
```bash
npm i @formkit/auto-animate
```
```tsx
"use client"
import { useAutoAnimate } from "@formkit/auto-animate/react"

function Todos({ items }: { items: Todo[] }) {
  const [parent, enableAnimations] = useAutoAnimate({ duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" })
  return <ul ref={parent}>{items.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
}
```
Vanilla: `import autoAnimate from "@formkit/auto-animate"; autoAnimate(el)`. Vue: `v-auto-animate` directive.

## Taste rules
- Lower the default duration (250 ms) to ~150-200 ms for product UI.
- Use `enableAnimations(false)` during bulk operations (initial load, "select all", sorting 500 items).
- Children need stable `key`s; otherwise every item animates as removed + added.

## Gotchas
- It animates only **direct children** of the ref'd element.
- Respects `prefers-reduced-motion` by default (`disrespectUserMotionPreference: true` overrides it - don't).
- Don't combine with Motion `layout` on the same children.
- Parent `display: table`/`<tbody>` works but row height jumps can look rough; prefer list layouts.

Docs: https://auto-animate.formkit.com
