# Routing table

Part of the `superskill` router. The router's "Routing procedure" decides; this file settles the hard cases: when two descriptions fit, when none does, and when a job needs several skills in a row. Sizes and the pipeline are in `operating-model.md`. Skills outside this pack are in [external-skills.md](external-skills.md).

## How a route is picked

1. **Installed list.** The harness lists every installed skill with its description. Without that list, run `node scripts/skill-inventory.mjs --installed` from the superskill repository (`--match "<task words>"` ranks candidates, `--json` for tools), or read the `SKILL.md` frontmatter under `~/.claude/skills`, the plugin folders and the project's `.claude/skills`.
2. **Specific beats general.** Score candidates by how much of the task they name: the exact file format (`.docx`, `.pptx`, `.xlsx`, `.pdf`), platform (Vercel, AWS, Cloudflare, Figma, Sentry), product or medium (video, image, slides) beats a general discipline. A general sibling still owns the process around it.
3. **Siblings are the fallback.** No specific skill, or descriptions collide: use the table below.
4. **Ties**, in order: process skill first (intake, debugging, tutoring, research); the skill the user named or already used in this conversation; the narrower description; a sibling over an outside skill with the same scope (a plugin copy of a sibling, such as `ui-taste:ui-taste`, is the same skill: use the sibling). Still tied: pick one, name the runner-up in one line, move on. Ask the user only when the choice changes the deliverable (two competing visual styles, two output formats).
5. **Chains.** A job with stages gets one skill per stage, in this order: process -> domain -> output format -> verification. Say the chain in one line ("Chain: `deep-research` -> `explaining-visually` -> `anthropic-skills:docx` -> `verification-before-completion`"), then load each skill when its stage starts, not all at once. A later stage that turns out unneeded is dropped, not forced.
6. **Missing skill.** A route names a skill that is not installed: use the next row or the general sibling, and say which was missing. Never invent a name.

## Common chains

| Job | Chain |
|---|---|
| Research report as a Word file | `deep-research` -> `explaining-visually` -> `anthropic-skills:docx` -> `verification-before-completion` |
| Pitch deck or slides as .pptx | `positioning` -> `copywriting` -> `anthropic-skills:pptx` |
| Analyze data, hand back a spreadsheet | `data-analysis` -> `anthropic-skills:xlsx` |
| Read or summarize a PDF paper | `anthropic-skills:pdf` (extract) -> `reading-papers` |
| Fill or edit a PDF form | `anthropic-skills:pdf` -> `verification-before-completion` |
| Landing page, then deploy on Vercel | `product-intake` -> `positioning` -> `copywriting` -> `ui-taste` + `frontend-architecture` -> `browser-qa` -> `vercel:deploy` |
| Figma design to code | `figma:figma-design-to-code` -> `ui-taste` -> `browser-qa` |
| Production error from Sentry | `systematic-debugging` (with `sentry:sentry-debug-issue` for evidence) -> `test-driven-development` |
| New feature, end to end | `product-intake` -> `writing-prds` -> `api-design` -> `writing-plans` -> `orchestrating-agents` -> `code-review` -> `shipping-releases` |
| Study a topic with a diagram | `tutoring` -> `explaining-visually` |
| Explainer or promo video | `positioning` or `copywriting` (script) -> `hyperframes` |
| Finish and commit | `verification-before-completion` -> `git-workflow` |

## Siblings


| Request looks like | Start with | Then |
|---|---|---|
| "Build / make / I have an idea for ..." | `product-intake` | `product-discovery` (L) or `writing-prds` (M) -> pipeline |
| "Add / change feature X" | `product-intake` (short) | `writing-prds` (lite) -> `writing-plans` |
| "What should we build / roadmap / prioritize" | `product-discovery` | `prioritizing-work`, `product-metrics` |
| "Execute the plan / work orders" | `orchestrating-agents` | discipline skills per work order |
| Bug, error, failing test, "why does ..." | `systematic-debugging` | `test-driven-development` (regression test) |
| UI, page, component, design, animation, "make it look ..." | `ui-taste` + `frontend-architecture` | `browser-qa` |
| Animate one element / a group / a drag, swipe or sheet | `animate` / `choreograph` / `gestures` | `review-animations` |
| "Does this motion feel right?", review animations in a diff | `review-animations` | `animation-performance` |
| App-wide motion: bad / missing / too much ("feels slow") | `improve-animations` / `find-animation-opportunities` / `remove-animations` | `animate` |
| Janky, stuttering, dropped frames | `animation-performance` | `performance-optimization` |
| Content jumps on load or after a click, CLS | `fix-layout-shift` | `browser-qa` |
| "Try the worst case", edge-case data in a component | `break-ui` | `browser-qa` |
| "Give me a few UI options / versions to compare" | `prototype` | `ui-taste` |
| Interaction polish details; Apple-style fluid UI; "what's that effect called" | `design-engineering`; `apple-design`; `animation-vocabulary` | `animate` |
| Library for OTP, charts, dnd, virtualization, state, class utilities | `pick-ui-library` (after `ui-taste`'s matrix) | `frontend-architecture` |
| End of a UI session with design corrections, "stop making that mistake" | `learn-taste` | - |
| Unclear which motion/polish skill fits | `ui-taste` (its skill flow; ask the user stage, scope, symptom) | the skill it names |
| Mobile app, PWA, "put it on my phone" | `mobile-and-pwa` | `frontend-architecture` |
| API, endpoint, contract, webhook | `api-design` | `backend-architecture`, `security-hardening` |
| Database, schema, migration, query | `data-modeling` | `performance-optimization` |
| Auth, permissions, secrets, "is this secure" | `security-hardening` | `threat-modeling` |
| "Will it scale / load / slow / p99" | `scalability` or `performance-optimization` | `operations-sre` |
| Deploy, CI/CD, monitoring, incident | `operations-sre` | `shipping-releases` |
| New project: which language/DB/hosting | `choosing-a-stack` | `backend-architecture` |
| LLM/AI feature inside a product | `building-ai-features` | `security-hardening` (LLM Top 10) |
| Positioning, landing copy, pricing page, launch, SEO, growth, posts | `positioning` (if none exists) | `copywriting` / `launch-planning` / `seo` / `growth-experiments` / `content-and-social` |
| "Review / audit this" | `code-review` | lens skills |
| "Test it in the browser / does it work" | `browser-qa` | `systematic-debugging` |
| "Ship / release / deploy it" | `shipping-releases` | `launch-planning` |
| "Teach me / explain / I have an exam / help me study X" | `tutoring` | `explaining-visually`, domain skill |
| Math problem, proof, derivation | `math-reasoning` | `tutoring` if the user is learning |
| "Read / summarize / critique this paper", arXiv link | `reading-papers` | `ml-research` to reproduce |
| ML / deep learning / RL experiment, "train", "DQN", "PPO" | `ml-research` | `rapid-prototyping`, `data-analysis` |
| "Quick prototype / spike / try something" | `rapid-prototyping` | `product-intake` if it should become real |
| "Research / compare / what's the state of ..." | `deep-research` | `explaining-visually` for the report |
| Dataset, CSV, metrics, "analyze this" | `data-analysis` | `explaining-visually` |
| Philosophy, ethics, "what do you think about ...", open-ended ideas | `philosophical-dialogue` | `deep-research` for sources |
| "Make a report / chart / diagram and show it" | `explaining-visually` | (Jarvis: `show_artifact`) |
| Task arrived from the Jarvis daemon (Jarvis context block present) | `jarvis-mode` | route as usual |
| Writing or refactoring code in any work order | `clean-code` | `test-driven-development` |
| Branch, commit, PR, worktree, history rewrite | `git-workflow` | `shipping-releases` |
| "Is this plan ready to build?" | `plan-review` | `orchestrating-agents` |
| "Create a new skill" | `writing-skills` | - |
| Anything about to be called done | `verification-before-completion` | - |
| Word, PowerPoint, Excel or PDF file named as the output | the Anthropic file skill (`anthropic-skills:docx`, `pptx`, `xlsx`, `pdf`) | the sibling that owns the content |
| Vercel, Figma, Sentry, AWS, Cloudflare named in the task | that platform's skill (see [external-skills.md](external-skills.md)) | the sibling that owns the discipline |

## Red flags for routing

| Thought | Reality |
|---|---|
| "The pack has a skill for this, good enough" | A skill for the exact format or platform wins; the sibling runs the process around it. |
| "I'll load every skill in the chain now" | Load each when its stage starts. |
| "Two fit, I'll ask the user" | Use the tie order. Ask only if the deliverable changes. |
| "That skill probably exists" | Only route to names in the installed list. |

## Red flags for the partner skills

| Thought | Reality |
|---|---|
| "I'll just give them the answer" (learning context) | If they're learning, `tutoring` decides - usually guide first. |
| "The math looks right" | `math-reasoning`: no final answer without an independent check. |
| "The paper says it works" | `reading-papers`: audit claims against evidence. |
