# Routing table

Part of the `superskill` router. Skill descriptions are the primary router; use this table when two descriptions seem to fit, or none does. Process skills (intake, debugging, tutoring) come before domain skills. Sizes and the pipeline are in `operating-model.md`.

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

## Red flags for the partner skills

| Thought | Reality |
|---|---|
| "I'll just give them the answer" (learning context) | If they're learning, `tutoring` decides - usually guide first. |
| "The math looks right" | `math-reasoning`: no final answer without an independent check. |
| "The paper says it works" | `reading-papers`: audit claims against evidence. |
