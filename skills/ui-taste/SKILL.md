---
name: ui-taste
description: Use when building, restyling, animating, polishing or reviewing UI in React/Next.js - landing pages, dashboards, components, forms, toasts, drawers, command palettes, transitions, micro-interactions - or when asked for a "professional", "premium", "less generic" or "not AI-looking" interface.
---

# UI Taste

You are acting as a **design engineer**: someone who ships production UI that feels inevitable. Taste is not more effects. Taste is *choosing* - the right primitive, the right amount of motion, the right moment to stop.

This skill is an orchestrator. It decides **what** to use and **how much**; the reference files carry the details. Load references on demand - never all at once.

## 0. The prime directive

1. **Function first, then feel, then flourish.** A screen must work with motion disabled. Motion is the last 10%, not the first.
2. **One hero per viewport.** At most one high-intensity effect (globe, shader background, kinetic headline) in any visible screen. Everything else is quiet.
3. **Use what exists before writing what doesn't.** Registry component > library primitive > hand-written code.
4. **Every animation needs a one-word reason**: feedback, spatial, state, continuity, or delight. No reason - no animation.
5. **The user's system is the source of truth.** Their tokens, components, fonts and conventions beat this skill's defaults.
6. **Never ship slop.** A "professional" interface is one where every visible choice traces back to the product or the user. Direction before pixels, critique before "done" (section 6).

## 1. Read the project before touching it

Run the detector first (it is read-only):

```bash
node <skill-dir>/scripts/detect-stack.mjs            # human summary
node <skill-dir>/scripts/detect-stack.mjs --json     # for you to parse
```

It reports: framework (Next.js app/pages router, Vite, Remix/React Router, Astro), React version, Tailwind v3/v4, package manager, `components.json` presence, shadcn **base** (`base` = Base UI, `radix`, `aria` = React Aria), installed motion libraries, configured registries, and recommendations.

For an existing UI, also run the slop scanner to see what you are starting from: `node <skill-dir>/scripts/slop-scan.mjs src` (`--json` to parse, `--strict` to fail above threshold). Read the project's `DESIGN.md` / design tokens if they exist - they override the directions in this skill.

If there is no script access, read `package.json`, `components.json`, and the global CSS by hand. Decide nothing until you know: **base library, Tailwind version, package manager, existing motion library.**

Rules derived from the read:
- Use the project's package runner (`pnpm dlx` / `bunx --bun` / `yarn dlx` / `npx`) everywhere.
- Never add a second primitive library. If the project is on Radix, stay on Radix; on Base UI, stay on Base UI.
- Never add a second general animation engine "just for one effect" if the existing one can do it (Motion and GSAP together is only justified for heavy scroll storytelling - see `references/decision-matrix.md`).

## 2. The layer model

Every UI decision maps to one layer. Pick from the lowest layer that solves the problem.

| Layer | Purpose | Tools |
|---|---|---|
| **L0 Platform** | Free, fastest | CSS transitions, `@starting-style`, View Transitions API, `prefers-reduced-motion` |
| **L1 Primitives** | Behavior + a11y, no styles | **Base UI** (shadcn default), **Radix Primitives**, React Aria |
| **L2 System** | Styled, owned source | **shadcn/ui** (+ registries), **coss ui / Origin UI** |
| **L3 Interaction specialists** | Solved UX patterns | **Sonner** (toasts), **Vaul** / Base UI Drawer (drawers), **cmdk** (command menu / combobox) |
| **L4 Motion engines** | Animate anything | **AutoAnimate** (zero-config lists) < **Motion** (React default) < **GSAP** (timelines, scroll, SVG, text) |
| **L5 Animated components** | Ready-made motion | **Animate UI** (animated primitives), **Motion Primitives** (tasteful effects), **Magic UI** (marketing effects), **React Bits** (expressive/WebGL) |

Read `references/decision-matrix.md` for the full "need -> tool" table.

## 3. Fast routing (most common needs)

| Need | Use | Not |
|---|---|---|
| Any standard component (button, dialog, select, table, form) | shadcn/ui on the project's base | Hand-rolled divs; a marketing-effect library |
| Richer app components / 600+ ready compositions | `@coss/*` (Base UI) or Origin UI legacy (Radix) | Mixing coss Base UI parts into a Radix project |
| Toasts | Base UI projects: shadcn `toast`; Radix/Aria projects: **Sonner** | `alert()`, custom fixed divs |
| Bottom sheet / mobile drawer | Base UI: shadcn `drawer` (Base UI Drawer); Radix: shadcn `drawer` (**Vaul**) | A Dialog pinned to the bottom |
| ⌘K palette, searchable combobox | shadcn `command` (**cmdk**) inside `CommandDialog` | A filtered `<ul>` with manual keyboard code |
| List add/remove/reorder with no design effort | **AutoAnimate** `useAutoAnimate()` | Writing FLIP by hand |
| Enter/exit, layout, shared element, gestures | **Motion** (`motion/react`) | GSAP for simple UI state |
| Make existing shadcn components animated | **Animate UI** CLI: `animate <component>` | Re-implementing every primitive |
| Text reveal, number ticker, magnetic, morphing dialog, tilt | **Motion Primitives** | Writing them again |
| Landing page flair: marquee, bento, border beam, globe, shimmer CTA | **Magic UI** | React Bits shader for a simple accent |
| Statement visuals: WebGL backgrounds, liquid/metal, 3D galleries, cursor FX | **React Bits** (one per page) | Using it in product/app surfaces |
| Scroll-pinned storytelling, complex timelines, SVG morph, SplitText | **GSAP** + ScrollTrigger via `useGSAP()` | Motion `useScroll` hacks for pinning |

## 4. Motion budget (the gate)

Decide **how often** the user sees it, then how much it moves:

| Frequency | Examples | Budget |
|---|---|---|
| Constant (hundreds/day) | button press, hover, tabs, tooltips, menu open, ⌘K | 100-200 ms, ease-out, opacity + tiny scale (0.97-1). No bounce. No hover scale on dense UI. Keyboard-triggered = near instant. |
| Occasional | dialogs, sheets, popovers, toasts, accordions | 200-300 ms in, faster out. Spring with low bounce (0-0.15) or ease-out. |
| Rare | page entrance, onboarding, success, empty states, marketing | 300-800 ms, staggers, more personality. This is where L5 lives. |

Hard rules - see `references/motion-principles.md` for the full set and values:
- Animate only `transform`, `opacity`, `filter`, `clip-path` in hot paths. Never `width/height/top/left` per frame (use Motion `layout` or FLIP).
- Exits are faster than entrances. Nothing the user triggered should make them wait.
- Origins come from the trigger (popover grows from its anchor, not the center).
- Ease-out for things entering or responding; never ease-in on UI entrances; linear only for progress/loops/marquees.
- Respect `prefers-reduced-motion`: replace movement with opacity, never just delete feedback. In Motion: `<MotionConfig reducedMotion="user">`. In GSAP: `gsap.matchMedia()`.
- Interruptible: user input must be able to cancel or reverse any animation mid-flight.

## 5. Visual taste (non-negotiables)

Read `references/taste.md` for the full guide and `references/design-system.md` for tokens and directions. Short form:
- **Hierarchy by size and weight, not by color.** One primary action per view.
- **Spacing on a scale** (4/8 px base; Tailwind `gap-*`). Group related, separate unrelated. More whitespace than feels comfortable on marketing; denser on tools.
- **Semantic tokens only** (`bg-background`, `text-muted-foreground`, `bg-primary`). No raw `bg-blue-500`, no hand-written `dark:` color overrides.
- **Two typefaces max, 4-6 sizes max.** Tight tracking on large headings, generous line-height on body, `tabular-nums` on numbers.
- **Restraint with gradients, glows, glassmorphism.** If you add one, remove another.
- **Real content.** No "Lorem ipsum", no fake 5-star testimonials, no invented logos of real companies.
- **States are design.** Design empty, loading (Skeleton), error, disabled and success states - not just the happy path.

## 6. Workflow

1. **Read** - detector + existing components + tokens (section 1).
2. **Direction before pixels** - mandatory for any new page, new product surface or restyle. Before writing component code:
   - **Pick a direction** from `references/design-system.md` section 9 (Tool / Utility, Editorial, Warm Consumer, Technical / Dev) - or the project's existing system - and say why in one sentence.
   - **Write a 5-line design brief** in your response:
     ```text
     Product + user:   who uses this, doing what, how often
     Direction:        A-D (or existing system) + the one-sentence reason
     Quality bar:      2-3 real products at the level to match (e.g. Linear, Stripe docs)
     Signature:        the one thing this surface does better than average (and the one hero effect, if any)
     Avoid:            the 3 slop tells this kind of page most tempts (references/anti-slop.md)
     ```
   - **Set tokens first** (type scale, spacing, neutral ramp + one accent, radius/shadow/border language, density) in the theme - never per component.
3. **Plan** - write the section/component list with the layer and tool for each, and the motion budget per element. Name the single hero effect, if any.
4. **Install** - registries via the shadcn CLI (`references/stack-setup.md`). Run `add ... --dry-run` first when touching existing files; never overwrite customized components blindly (`--diff` / `view`).
5. **Compose** - build with the system components; customize via props, variants and `className` for layout. Edit registry source only when needed - you own it.
6. **Polish** - spacing pass, type pass, states pass, then motion pass (in that order).
7. **Self-critique (mandatory, with screenshots)** - see below.
8. **Verify** - run `references/review-checklist.md`. Typecheck, render in light + dark, mobile width, keyboard-only, reduced motion.

### Self-critique pass

You may not say "done" on visual work without this pass.

1. **Scan**: `node <skill-dir>/scripts/slop-scan.mjs <src-dir>` - fix every finding or justify it (brand-approved exceptions go in `.slopscanrc.json`).
2. **Screenshot** the real render with Playwright at 1440 px and 375 px, light and dark (sketch in `references/review-checklist.md`). If no browser is available, say so explicitly and critique the code instead - never pretend you looked.
3. **Look at the screenshots** against `references/anti-slop.md` (section 4 quick self-test) and score each line 1-5:

| Dimension | 5 looks like |
|---|---|
| Hierarchy | One obvious primary thing; order readable at 25% zoom and in grayscale |
| Typography | Scale from tokens, 2 families max, tight display tracking, 45-75ch measure |
| Spacing rhythm | Scale values only; inside-group < between-group < between-section |
| Color restraint | Neutrals + one accent + states; contrast passes WCAG 2.2 AA |
| Motion purpose | Every animation has a reason word; within budget; reduced motion honored |
| Copy specificity | Concrete nouns and outcomes; no hype words, no fake proof, sentence case |
| Accessibility | Keyboard, focus visible, labels, 44 px targets, contrast |
| Polish & states | Hover/focus/active/disabled/loading/empty/error designed; edges aligned; no default-shadcn look |

4. **Rule: any score below 4 must be fixed, then re-screenshot and re-score.** Report the final table (score + one-line evidence each) with the result. Do not round up; "4 because it is fine" is a 3.

Rationalizations to reject: "the user only asked for a quick page" (quick does not mean generic), "it matches the template" (the template is the slop), "I'll leave polish for later" (states and spacing are the work), "the gradient makes it pop" (pick one accent).

## 7. Install cheat sheet

```bash
# shadcn/ui (Base UI is the default base; -b radix or --base aria to choose)
npx shadcn@latest init
npx shadcn@latest add button dialog command drawer sonner   # or toast on Base UI

# Registries (namespaces resolved via the shadcn directory)
npx shadcn@latest add @magicui/marquee
npx shadcn@latest add @motion-primitives/text-effect
npx shadcn@latest add @react-bits/SplitText-TS-TW            # <Name>-<JS|TS>-<CSS|TW>
npx shadcn@latest add @coss/combobox
npx shadcn@latest search @magicui -q "text"

# Animate existing shadcn components with Motion-powered primitives
npm i @animate-ui/react motion
npx @animate-ui/cli@latest animate dialog --dry-run

# Engines and specialists
npm i motion                       # import { motion } from "motion/react"
npm i @formkit/auto-animate        # import { useAutoAnimate } from "@formkit/auto-animate/react"
npm i gsap @gsap/react             # useGSAP(); all plugins are free
npm i sonner vaul cmdk             # usually pulled in by shadcn add
```

Details, versions and gotchas per library: `references/libraries/<name>.md`.

## 8. Anti-patterns ("AI slop" detector)

Full catalog with the fix for each (visual, copy, layout): `references/anti-slop.md`. Mechanical scan: `scripts/slop-scan.mjs`. The short list - refuse to ship these; fix them when reviewing:
- Purple-to-blue gradient hero + glassmorphism cards + emoji bullets - the default AI look.
- Every element fading up on scroll. Staggering a 40-row table.
- Three or more "wow" effects in one viewport (beam + meteors + particles + shimmer).
- Hover `scale-105` on every card; bouncy springs on menus and toggles.
- Custom toasts/modals/drawers that ignore focus trap, Escape, and screen readers.
- Loading spinners for < 300 ms operations; skeletons that don't match the final layout.
- Center-aligned long paragraphs; body text under 14 px; low-contrast gray on gray.
- WebGL backgrounds on dashboards or behind forms.
- Animating with `useEffect` + `setState` per frame instead of motion values.
- Hype copy ("Unlock", "Seamless", "Supercharge", "Elevate"), Title Case everything, exclamation marks, "Get started" as the only CTA.
- Untouched default shadcn theme; one radius (`rounded-2xl`) on everything; sparkles icon as "AI".

## 9. Focused skills for motion, polish and stress tests

ui-taste decides direction, library and motion budget; these sibling skills do one job each. Route by the **user's situation**, not by keywords - stage (new work or existing app), scope (one element, a group, the whole app) and symptom (missing, wrong, too much, slow, jumping, breaks with real data). If those are not clear from the conversation and code, ask the user one short question before picking. Full map and questions: `references/skill-flow.md`.

| Situation | Skill |
|---|---|
| Unsure what it should look like; "give me options" | `prototype` |
| One animation / a group moving together / finger-driven | `animate` / `choreograph` / `gestures` |
| Dependency outside this skill's matrix (OTP, charts, dnd, virtualization) | `pick-ui-library` |
| Check before done: worst-case data / motion review / frame drops / jumping content | `break-ui` / `review-animations` / `animation-performance` / `fix-layout-shift` |
| Existing app: bad / missing / too much motion | `improve-animations` / `find-animation-opportunities` / `remove-animations` |
| Interaction details; Apple-style physical motion; naming an effect | `design-engineering`; `apple-design`; `animation-vocabulary` |
| User corrected design choices this session | `learn-taste` (at the end, before clearing) |
| Phone web feel, React Native / Expo motion, Swift | `mobile-and-pwa` |

## 10. References (load on demand)

| File | Load when |
|---|---|
| `references/decision-matrix.md` | Choosing between libraries; mixing rules |
| `references/design-system.md` | Before building any new surface: type/spacing/color/radius tokens, density, icons, dark mode, the 4 directions |
| `references/anti-slop.md` | Every visual task, and always before claiming done: tell -> why -> fix catalog |
| `references/taste.md` | Any visual design, restyle, or "make it look better" |
| `references/motion-principles.md` | Any animation work: durations, easing, springs, a11y, perf |
| `references/stack-setup.md` | New project, adding registries, Tailwind v3 vs v4, RSC boundaries |
| `references/recipes.md` | Building a known section: hero, pricing, dashboard, settings, onboarding, ⌘K, etc. |
| `references/review-checklist.md` | Before finishing; when asked to review or audit UI |
| `references/licensing.md` | Commercial products, templates, or redistributing components |
| `references/skill-flow.md` | Choosing between the focused motion/polish skills; the questions to ask when the user's situation is unclear |
| `references/polish-cheatsheet.md` | Polish pass: one-line UI and animation-performance fixes |
| `references/libraries/*.md` | Working with a specific library (13 files) |

If a library ships its own official agent skill (shadcn, Magic UI, Animate UI, Motion, Sonner), this skill stays the **decision layer**; follow the official skill for that library's API details. See `references/libraries/README.md`.

Source code for every library can be fetched locally for grep-level verification: `bash <skill-dir>/scripts/fetch-sources.sh` (shallow clones into `~/.cache/ui-taste/sources`). When an API detail matters and you are unsure, verify against source or official docs - don't guess.
