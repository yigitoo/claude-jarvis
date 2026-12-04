# Skill flow: which focused UI skill fits the user's situation

Part of `ui-taste`. Load when the request is about motion, interaction polish, stress-testing or taste upkeep and it is not obvious which focused skill to open, or when the user asks "which skill should I use?".

Read the chosen skill's SKILL.md before describing it to the user; the summaries here are for orientation only. Recommend **one** skill (or one short sequence) for the user's situation, say why in one sentence, and name the skill they will want next. Do not recite this map back to them.

## Route by the user's situation, not by keywords

Before recommending, establish three facts. Read them from the conversation and the code first; ask only for what is still unknown, one question at a time, multiple-choice where possible.

| Fact | Why it matters | Ask if unclear |
|---|---|---|
| Stage: idea, building, checking, or existing app upkeep | Decides between the main flow and the upkeep skills | "Are you building something new right now, or improving an app that already exists?" |
| Scope: one element, a group, a whole app | `animate` vs `choreograph` vs `improve-animations` | "Is this about one element, several things moving together, or the motion across the whole app?" |
| Symptom: missing, wrong, too much, slow, jumping, breaks with real data | Picks the upkeep or checking skill | "What bothers you most: it feels static, it feels wrong, too much moves, it stutters, or things jump around?" |

Also note the platform (web, React Native / Expo, native iOS) and whether the user can test on a real device; both change which skill and which verification apply.

If two skills still fit after the facts are known, ask one either/or question naming both ("Do you want a plan for the whole app (`improve-animations`) or a strict review of this diff (`review-animations`)?"). Never guess silently and never run both.

## The main flow: idea -> shipped

1. **Not sure what it should look or feel like?** `prototype` - several genuinely different versions behind a live picker; the chosen one is promoted into the real code.
2. **Build it.** Pick by what is moving:
   - `pick-ui-library` first when the task needs a dependency outside the component system (OTP, charts, drag and drop, virtualization, number animation). Components, toasts, drawers and command menus are decided by `ui-taste` itself.
   - `animate` - one animation: whether to animate at all, then tool, properties, curve, duration, interruption, exit.
   - `choreograph` - several elements moving together: staggers, hero entrances, view swaps, an item leaving while siblings close the gap.
   - `gestures` - the finger drives it: drag, swipe, sheets, snap points, swipe-to-dismiss.
   - `mobile-and-pwa` - any of the above in React Native or Expo, or native Swift.
3. **Try to break it before calling it done.**
   - `break-ui` - worst-case data (long names, empty lists, huge counts, non-Latin text) behind a toggle, with a report of what broke.
   - `review-animations` - strict review of the motion in the diff; approval is earned.
   - `mobile-and-pwa` - if it runs on a phone as a web app: sticky hover, 100vh, input zoom, safe areas.
   - `animation-performance` - if anything drops frames.
   - `fix-layout-shift` - if anything jumps while loading or after a click.
4. **Learn from the session.** `learn-taste` - run at the end of the session, before clearing: turns every design correction the user made into a rule with its reason, so the next agent does not repeat it.

## Upkeep: an app that already exists

Not feature work; run these when the app "feels off".

| The problem is | Skill | Edits code? |
|---|---|---|
| *Bad* motion across the app | `improve-animations` | No - prioritized, self-contained plans for other agents |
| *Missing* motion, "feels static" | `find-animation-opportunities` | No - proposals with exact values; build accepted ones with `animate` |
| *Too much* motion, "feels slow" | `remove-animations` | Only to subtract |

If the user cannot say which, ask: "Is the problem bad motion, missing motion, or too much motion?"

## Knowledge underneath

Reach for these when knowledge, not a process, is missing.

- `design-engineering` - interaction polish and the invisible details (press states, popover origin, tooltip timing, transitions vs keyframes, clip-path). The fallback when no narrower skill fits.
- `apple-design` - fluid, physical motion and Apple-style interface principles, translated for the web.
- `animation-vocabulary` - when the problem is the word: "what's it called when..." -> the exact term to prompt with.

## Common situations

| The user says | Reach for |
|---|---|
| "Animate this" | `animate` |
| "These should come in one after another" | `choreograph` |
| "It doesn't follow my finger" | `gestures` |
| "It stutters" / "it's janky" | `animation-performance` |
| "Does this animation feel right?" | `review-animations` |
| "Make the app feel better" | `improve-animations` (ask first if they mean visuals rather than motion) |
| "What could animate here?" | `find-animation-opportunities` |
| "Too much is moving" | `remove-animations` |
| "Give me a few options" | `prototype` |
| "Which library should I use?" | `ui-taste` decision matrix, then `pick-ui-library` for anything it does not cover |
| "Works in Chrome, feels wrong on my phone" | `mobile-and-pwa` |
| "Try the worst case" | `break-ui` |
| "The page jumps while it loads" / "the button moved as I clicked" | `fix-layout-shift` |
| "What's that bouncy thing called?" | `animation-vocabulary` |
| "Stop making that mistake" | `learn-taste` |

Adapted from emilkowalski/skills `ask-emil` (MIT), rewritten as a situation-based router that asks the user when the situation is unclear.
