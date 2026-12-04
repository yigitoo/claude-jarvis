---
id: BRIEF-site
title: "jarvis.yigito.com, rebuilt around the voice pill"
status: approved
date: 2026-12-04
---

# Brief: jarvis.yigito.com, rebuilt around the voice pill

Skills run, in order: `superskill` (router) -> `product-intake` (this file) -> `positioning` (one page, `positioning.md`) -> `copywriting` (`copy-deck.md`) -> `ui-taste` + `frontend-architecture` (the build) -> `browser-qa` (`qa.md`) -> `code-review` (`review.md`) -> `verification-before-completion` (`verification.md`).

## The ask (in the user's words)

"yaptigin site bu mu cidden" ("is THIS really the site you made?"). Earlier rounds: "AI slop", "something more useful and modern", "unique and stylish", "be inspired by the Claude app", "use this palette for branding: #5A0104 #FE0102 #FD9503 #FDE9D6", "I said use it as a PALETTE". Then: build it with our own superskill pack, with Bun, GSAP and UI libraries where they earn their place.

## Why

The site is the first thing anyone sees of Jarvis, and the current one is the median dark SaaS template: near-black page, an orange tracked-caps eyebrow over every section, text-left/screenshot-right rows, tiny device mockups, one phone frame rendering as a black box. Nothing on it could only belong to Jarvis. The owner is embarrassed to link it. That is the pain; it is real, not hypothetical (it is the reason for this request).

## Who

Developers who already run Claude Code (or Codex, Gemini CLI, OpenCode) on their own machine and want to start, watch and approve that work away from the desk. Solution-aware skeptics arriving from GitHub, a Show HN style post or a friend's link. They read install scripts before piping them to `sh`.

## Desired outcome

A visitor understands in five seconds what Jarvis is (a voice-and-phone remote for the coding agent on your own computer), sees the real app at a legible size, trusts the safety model enough to read the install script, and copies the one-liner.

Goals: the pill as the identity; the real app shown large; a crisp safety spec; a working copyable install command per OS; the studio (47 skills) as a dense index.
Non-goals: pricing, signup, analytics, a blog, docs hosting (docs stay in the repo).
Anti-goals (failure even if it works): any invented proof (users, logos, quotes, benchmarks); any claim of a release that does not exist; gradients; a tracked-caps eyebrow over every section; motion that makes the reader wait for content.

## Approaches considered

```
A) Minimal  - keep the static site/ folder, restyle in place (vanilla HTML/CSS/JS, no build)
              Effort S  Risk Low   Trade-off: copy stays in markup (no deck keys), no GSAP/Tailwind,
              the user explicitly asked for Bun + GSAP + libraries, so it fails the ask.
B) Picked   - Astro 5 static site in apps/jarvis-site, built with Bun; Tailwind v4 via @tailwindcss/vite;
              GSAP (+ ScrollTrigger) for the one hero timeline and restrained scroll reveals;
              copy rendered from keys in src/copy.ts that mirror the copy deck.
              Effort M  Risk Low   Trade-off: a build step and ~200 MB of dev dependencies.
C) Vite + React 19 + Radix (the app's own stack) as a single-page app
              Effort M  Risk Med   Trade-off: ships React (~45 KB gz) to render three widgets (tabs,
              copy button, disclosure); content arrives after JS unless SSG is bolted on.
```

Recommendation and call (mine): **B**. Astro emits plain HTML per page with zero JS by default, so the content is there before any script runs and the only JS shipped is the pill, the tabs and GSAP. Components and a keyed copy module give the copy deck a real contract. Tailwind v4 is the app's styling engine, so tokens carry over (`apps/jarvis-app/src/styles.css`, the Ember palette). A headless component library is not added: the three widgets are a native `<details>`, a native `<button>` with the Clipboard API, and one ARIA tabs module of about 60 lines that follows the APG pattern; Radix or Ark would bring React or another runtime for that. If the site grows interactive surfaces, revisit with Astro islands + Ark UI.

## Scope

- In: `apps/jarvis-site/` (Astro project, own `package.json` + `bun.lock`), its `public/` (CNAME, robots, sitemap, 404, og.png, favicon, apple-touch-icon), a build step that copies `site/install.sh` and `site/install.ps1` into `dist/`, `.github/workflows/site.yml` (Bun, build, upload `dist`), the old static files in `site/` removed (install scripts stay where their owner works on them), screenshots in `docs/jarvis/screenshots/site-*.png`.
- Out: `site/install.sh`, `site/install.ps1` and their tests (another agent owns them), `apps/jarvis-app/**`.

## Size

M: one page, one new package, one workflow change, no backend.

## Constraints

- Facts must match the repository: no release tagged; Windows experimental; daemon on loopback plus `tailscale serve`, never funnel; high risk is deny-by-default with hold to allow; approvals expire after 10 minutes; speech is local whisper.cpp (multilingual), optional Parakeet (English only), browser speech as fallback; spoken replies with Kokoro are in progress, Turkish not covered.
- Palette as flat fields: oxblood `#5A0104` hero field, pearl `#FDE9D6` type, ember `#FD9503` pill and signal, `#FE0102` only for risk and live. No gradients except the pill's own glow. WCAG AA contrast.
- Pages serves at the root of jarvis.yigito.com; Astro emits relative-safe absolute paths at `/`, and `bun run preview` serves `dist/` for checks.
- Root `npm` scripts must keep working: the site is excluded from the npm workspaces (explicit list in the root `package.json`) so `npm ci` and the root `typecheck`/`test`/`build` do not pick it up.
- The pill port keeps the MIT attribution to Hex and points to `NOTICE.md`.

## Design (decided)

1. Nav: wordmark, How it works, The app, Safety, Skills, GitHub, Install.
2. Hero: full-bleed oxblood field. Left: headline, one-sentence value, the install one-liner with a copy button, GitHub link, the "no release yet" line. Right/below: the large canvas pill playing a scripted loop (caption types "Jarvis, ship the docs fix" -> listening -> transcribing -> thinking -> approval card "git push origin docs-fix", Medium risk -> done with a one-line result). Labelled as a demo of the interface. Pointer near the pill drives the voice level. Reduced motion: a still frame. Paused offscreen.
3. How it works: one horizontal diagram strip (computer -> tailnet -> phone) drawn in SVG/HTML, not three cards.
4. The app: a tabbed viewer (Approvals / Live reports / Voice / Brain / Gestures), two lines of copy and one big real screenshot per tab, light and dark via `<picture>`.
5. Safety: a spec table (allowed / asks / denied, network, devices, timeout).
6. Studio: the 47 skills as a dense index, grouped.
7. Install: OS tabs (macOS, Linux, Windows experimental) with the one-liner, what the script does in five lines, "Read the script" links, manual steps in `<details>`.
8. Footer.

Type: Schibsted Grotesk (variable, self-hosted via Fontsource) for everything; JetBrains Mono for commands. Four sizes. Sentence case. No eyebrows.

Left to the builder: exact crops, spacing, the motion curve details.

## Assumptions and open questions

- The install one-liners are final in shape; exact copy may change when the installer's owner finishes. Kept in one place (`src/copy.ts`) so it is a one-line change.
- Approval: the user's written brief (relayed by the coordinator on 2026-12-04) is the approved design; the stack choice, font choice and section order are my calls, listed above.

## Assignment and Kill/Continue (M/L, required)

Assignment: ship the rebuilt site to jarvis.yigito.com and show it to the owner by 2026-12-05, measured by the owner's verdict on the screenshots (target: no "slop" or "template" comment) and by zero axe violations and zero broken images in the QA run.
Kill/Continue: by 2026-12-12, if the owner still calls the page generic, or if fewer than 1 in 3 people the owner shows it to can say what Jarvis does after five seconds on the hero, stop polishing this layout and redo the hero direction with the owner in a visual-companion session.

## Next step

Build per `copy-deck.md`; QA in `qa.md`; review in `review.md`; evidence in `verification.md`.
