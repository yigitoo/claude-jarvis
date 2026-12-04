# Anti-slop catalog

"AI slop" is UI that looks assembled from the statistical average of every landing page and admin template: plausible, polished-looking, and instantly recognizable as nobody's decision. A professional interface is the opposite - every visible choice can be traced back to the product, the user, or the design system.

Use this file in three ways:
- **Before building**: skim the tells so you do not reach for them by default.
- **While building**: when you are about to add something "to make it pop", check it here first.
- **Before claiming done**: walk every section against the screenshots (see the self-critique pass in `SKILL.md` section 6) and run `scripts/slop-scan.mjs`.

Format of every entry: **Tell** - why it reads as slop - **Instead** (what a senior designer does).

The rule behind all of them: **if you cannot say why this element looks the way it does in one sentence that mentions the product or the user, it is a default, and defaults are slop.**

---

## 1. Visual tells

### 1.1 Purple / indigo / violet gradients
- **Tell**: `bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500` on the hero, the CTA, the card borders.
- **Why slop**: it is the single most common output of generators trained on 2021-2024 SaaS templates. It carries no brand information, so it reads as "no brand".
- **Instead**: start from the brand's one accent (or pick one deliberately from a direction in `design-system.md`). Use solid color for actions. If a gradient is earned (a brand moment, depth on an illustration), keep it one hue family with low hue distance (e.g. accent 600 -> accent 500), one per page.

### 1.2 Gradient text everywhere
- **Tell**: `bg-clip-text text-transparent bg-gradient-to-r ...` on the H1, the section titles, the stats, the pricing.
- **Why slop**: emphasis by costume. Once two things on a page are gradient text, neither is emphasized. It also tends to fail contrast at the light end of the ramp.
- **Instead**: emphasize with size, weight, and position. If the brand truly owns a gradient wordmark, it appears once (logo or one hero word), never on body-adjacent headings.

### 1.3 Glassmorphism as the default surface
- **Tell**: `backdrop-blur-xl bg-white/10 border-white/20` on cards, navbars, modals and badges at once.
- **Why slop**: blur over a flat or gradient background shows nothing - the effect only exists to look "modern". It also hurts contrast and costs GPU on scroll.
- **Instead**: pick one surface strategy (border, shadow, or tonal fill - see `design-system.md`). Use translucency in exactly one place where something real sits behind it (a sticky header over scrolling content, an overlay over imagery), with a solid fallback.

### 1.4 Glow and neon halos
- **Tell**: `shadow-[0_0_40px_rgba(139,92,246,0.5)]`, `shadow-purple-500/50`, blurred colored blobs behind cards, `drop-shadow` glows on icons.
- **Why slop**: a zero-offset colored halo is not depth, it is decoration. Light does not come from inside cards.
- **Instead**: depth has a direction: small y-offset, neutral color, low opacity, two layers (tight + ambient). On dark surfaces use a lighter surface tone or a 1 px border instead of a glow.

### 1.5 Bubbly radius on everything
- **Tell**: `rounded-2xl` / `rounded-3xl` on every card, input, button, image and badge; pills on things that are not pills.
- **Why slop**: one large radius applied uniformly flattens the hierarchy of containers and makes a tool look like a toy.
- **Instead**: a radius scale tied to element size (e.g. 4 / 6 / 10 / 16 px). Small controls get small radii, large containers slightly larger; nested radius = outer - padding. The direction decides the base (Tool: crisp; Warm Consumer: softer).

### 1.6 Emoji as icons and heading decoration
- **Tell**: "[rocket] Fast", "[sparkles] Features", "[lock] Secure" written with real emoji, emoji bullets in lists, emoji in buttons.
- **Why slop**: emoji render differently per OS, can't be themed, and signal "nobody designed the icon set". In headings they replace a clear word with a cute one.
- **Instead**: one icon set (lucide by default) at one stroke width, used only where an icon adds recognition (navigation, actions, status). Headings carry words, not pictograms.

### 1.7 The sparkles icon
- **Tell**: `Sparkles` / `Wand` / `Stars` next to every AI-related feature, "New", or headline.
- **Why slop**: it became the universal "AI did something" glyph; it says nothing about what happens.
- **Instead**: an icon that names the action (summarize -> `text`, generate -> `plus`/`file`, search -> `search`), or no icon and a precise label.

### 1.8 The template page skeleton
- **Tell**: centered hero (badge pill + gradient H1 + subhead + two buttons) -> logo cloud -> 3 feature cards with icon-in-circle -> testimonial grid -> pricing with "Most popular" -> gradient CTA band -> four-column footer.
- **Why slop**: it is the median landing page. The structure is chosen before knowing what needs to be said.
- **Instead**: start from the argument. What does the visitor need to believe, in what order, and what proof exists? Then pick sections: a product screenshot with annotations, a short demo, a comparison table, a single strong customer story, a changelog excerpt. Asymmetry and a left-aligned hero are allowed. Fewer, more specific sections beat the full template.

### 1.9 Fake proof: logos, testimonials, metrics
- **Tell**: "Trusted by" + Google/Stripe/Airbnb logos, 5-star quotes from "Sarah J., CEO", "10x faster", "99.9% uptime", "50,000+ teams" with no source.
- **Why slop**: invented proof is a liability (legal and trust), and readers can smell it.
- **Instead**: use real data the user gives you, or clearly marked placeholders: `[Customer logo]`, `{{testimonial: name, role, company}}`, `[metric - source needed]`. Leave a code comment listing what the owner must supply. If there is no proof yet, design without a proof section.

### 1.10 Stock 3D blobs and abstract shapes
- **Tell**: floating glossy 3D spheres, isometric illustration packs, abstract gradient meshes as the hero image.
- **Why slop**: they stand in for the product because the product is not shown.
- **Instead**: show the actual product (real screenshot, cropped and annotated), real photography, or nothing. A strong type-only hero is better than a meaningless render.

### 1.11 Too many accents
- **Tell**: blue buttons, purple badges, green icons, orange highlights, pink gradient - five hues fighting on one screen.
- **Why slop**: color is the strongest attention signal; spending it everywhere means nothing is important.
- **Instead**: neutral ramp + one accent + semantic states (success / warning / danger / info) used only for state. Data visualization gets its own categorical palette, scoped to charts.

### 1.12 Inconsistent radii, shadows and borders
- **Tell**: `rounded-lg` card next to `rounded-xl` card, `shadow-md` here and `shadow-2xl` there, some cards bordered and some not, in one view.
- **Why slop**: inconsistency reads as assembled-from-snippets.
- **Instead**: tokens. Define radius, shadow and border once (`design-system.md`) and use only the tokens. If two things look different, it must be because they are different levels of the hierarchy.

### 1.13 Default shadcn, untouched
- **Tell**: zinc neutrals, default `--radius`, default Inter/Geist, default `Card` with title + description + content, every page built from the demo blocks.
- **Why slop**: shadcn is a starting point by design; unmodified, it is the most recognizable look of 2024-2026.
- **Instead**: set the theme tokens from a chosen direction first (neutral hue, accent, radius, font, density). Then compose - not every group of content is a `Card`. Use lists, tables, dividers and plain sections.

### 1.14 One typeface, no scale
- **Tell**: Inter (or the system stack) at 14 / 16 / 18 / 20 / 22 / 24 / 30 / 36 / 48 with no ratio, every heading `font-bold`.
- **Why slop**: no voice and no hierarchy - sizes chosen one at a time.
- **Instead**: a modular scale with a chosen ratio and 5-7 steps (see `design-system.md`), weight used deliberately (500/600, rarely 700+), tracking tightened on display sizes, optionally a second face for display or mono for data. Inter is fine as a UI face; it is not fine as the only decision.

### 1.15 Gray on gray
- **Tell**: `text-gray-400` on `bg-gray-100`, placeholder-looking body text, muted text that fails 4.5:1.
- **Why slop**: "subtle" chosen by eye on a bright monitor; unreadable in sunlight and for low-vision users.
- **Instead**: check contrast. Body >= 4.5:1, large text and UI glyphs >= 3:1 (WCAG 2.2 AA). Use a muted token that was tested, not an arbitrary gray step.

### 1.16 Everything animates on scroll
- **Tell**: every section `whileInView` fade-up, staggered cards, counters ticking up, parallax on the logo cloud.
- **Why slop**: motion without information. The reader waits for content that was already loaded.
- **Instead**: motion budget (`motion-principles.md`). At most one choreographed moment per page; content is visible on load; motion is feedback, spatial continuity or a single earned delight.

### 1.17 Hover-lift on everything
- **Tell**: `hover:scale-105 hover:shadow-2xl transition-all duration-300` on every card.
- **Why slop**: implies everything is clickable; feels floaty; `transition-all` animates layout.
- **Instead**: hover affordance only on interactive elements, expressed as a subtle background/border change; scale only for small pressables (0.97-0.98 on press).

---

## 2. Copy tells

### 2.1 Hype verbs
- **Tell**: Unlock, Elevate, Seamless, Revolutionize, Supercharge, Empower, Streamline, Transform, Effortless, Next-gen, Cutting-edge, Game-changer, Harness, Leverage, Unleash, Skyrocket, "the power of", "take X to the next level".
- **Why slop**: these words describe a feeling about software, not software. They fit any product, so they say nothing about this one.
- **Instead**: say what it does, for whom, with a concrete noun and a number if one exists. "Unlock seamless collaboration" -> "Comment on any line of a PR without leaving the diff."

### 2.2 Vague benefit soup
- **Tell**: "Powerful features. Intuitive design. Built for teams." Three adjectives, no nouns.
- **Why slop**: interchangeable across every product.
- **Instead**: each feature line names the object and the outcome. If you do not know the product details, ask or leave a placeholder - do not invent generic ones.

### 2.3 Theater phrases
- **Tell**: "Built for the way you work", "Meet your new ...", "The future of ...", "Welcome to X", "Your all-in-one solution", "Get started in seconds".
- **Why slop**: performs a launch instead of describing a product.
- **Instead**: the first sentence names the category and the differentiator. "X is a [category] that [specific difference]."

### 2.4 Title Case Everything
- **Tell**: "Get Started For Free", "Our Powerful Features", every label and button in Title Case.
- **Why slop**: reads as shouting and as machine-formatted.
- **Instead**: sentence case for headings, buttons and labels unless the brand system says otherwise. Proper nouns keep their capitals.

### 2.5 Exclamation marks
- **Tell**: "Welcome back!", "Saved successfully!", "Let's go!"
- **Why slop**: forced enthusiasm; inflates every message to the same volume.
- **Instead**: calm, specific statements. "Saved. Changes sync to your team in a few seconds." Reserve exclamation for genuine celebration moments, at most one per flow.

### 2.6 Generic CTAs
- **Tell**: "Get Started" and "Learn More" as the only actions.
- **Why slop**: the button does not tell the user what they get.
- **Instead**: name the outcome: "Create a workspace", "See pricing", "Import from Jira", "Read the API docs".

### 2.7 Lorem ipsum and fake names
- **Tell**: "Lorem ipsum", "John Doe", "Acme Inc" left in shipped UI.
- **Instead**: realistic content in the product's domain, or explicit `[placeholder]` markers that are obviously unfinished.

---

## 3. Layout tells

### 3.1 No hierarchy / equal weight everything
- **Tell**: every block same size, same weight, same spacing; the primary action looks like the secondary ones.
- **Why slop**: the designer never decided what matters.
- **Instead**: one primary thing per view. Test: blur the screenshot (or view in grayscale at 25% size) - can you still tell what to look at first, second, third?

### 3.2 Center-aligned body text
- **Tell**: centered paragraphs, centered feature descriptions, centered lists.
- **Why slop**: ragged left edges are slow to read; centering is the "safe" default of templates.
- **Instead**: left-align anything longer than two lines. Center only short headlines, single CTAs, and empty-state messages.

### 3.3 Cramped or bloated spacing
- **Tell**: either `p-2 gap-2` everywhere (cramped) or `py-32` between every tiny block (bloated); same gap inside and between groups.
- **Why slop**: spacing chosen per element instead of from a scale and a density mode.
- **Instead**: spacing scale + proximity: space inside a group < space between groups < space between sections. Density follows the direction (Tool = compact, Editorial = airy).

### 3.4 Icons in every heading
- **Tell**: an icon before every H2, every card title, every list item.
- **Why slop**: icons used as decoration lose their meaning as signals.
- **Instead**: icons where they aid scanning or recognition (nav, actions, file types, status). Headings stand on their own.

### 3.5 Badge/kicker above every heading
- **Tell**: a pill "[sparkles emoji] New" or an uppercase tracked kicker ("FEATURES") above every section title.
- **Why slop**: a reflexive pattern; the heading should carry its own weight.
- **Instead**: use a kicker only when it adds information (a date, a category, a version). One per page is plenty.

### 3.6 Card-itis
- **Tell**: everything is in a bordered, rounded, shadowed card - even single lines of text, even cards inside cards.
- **Instead**: cards are for discrete, comparable, often clickable objects. Use whitespace, dividers, and headings to group everything else.

### 3.7 Dashboard filler
- **Tell**: four KPI cards with "+12.5%" green arrows and sparkline decoration above a generic chart and a "Recent activity" list.
- **Instead**: ask which 1-3 numbers the user acts on. Show those with context (period, comparison, target). Real tables with sortable columns beat decorative charts.

---

## 4. Quick self-test (30 seconds)

Answer honestly from a screenshot:
1. Could this page belong to a different product by swapping the logo? -> slop.
2. Count accent hues. More than one plus semantic states? -> slop.
3. Count effects (gradient, glow, blur, animated border, particles). More than one per viewport? -> slop.
4. Read the H1 aloud. Does it contain a hype verb or could it describe any product? -> slop.
5. Find the primary action in under a second at 25% zoom. Can't? -> no hierarchy.
6. Are radii, shadows and borders from a small consistent set? No -> slop.

Then run the scanner for the mechanical part:

```bash
node <skill-dir>/scripts/slop-scan.mjs src            # human report
node <skill-dir>/scripts/slop-scan.mjs src --json     # for you to parse
node <skill-dir>/scripts/slop-scan.mjs src --strict   # exit 1 above threshold (CI)
```

Configuration (`.slopscanrc.json` in the project root): `threshold`, `allowHues` (e.g. `["purple"]` when the brand really is purple), `allowWords`, `extraWords`, `ignore` (globs), `disable` (rule ids), `limits` (`backdropBlur`, `shadow2xl`, `largeRadius`, `accentHues`, `scrollReveal`, `hoverScale`, `genericCta`), `extensions`. Suppress one line with a `slop-scan-ignore` comment on it, or `slop-scan-ignore-next-line` above it.

The scanner catches the greppable tells (gradients, gradient text, blur/glow counts, emoji, hype words, radius density, accent-hue count). It cannot see hierarchy, rhythm or copy quality - that is what the screenshot critique is for. A clean scan is necessary, not sufficient.

---

Credits: several tells and the scored-critique idea are adapted from the design skills in gstack by Garry Tan (MIT, github.com/garrytan/gstack), rewritten for ui-taste.
