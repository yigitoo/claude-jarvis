# Skills outside the pack

Part of the `superskill` router, next to [routing.md](routing.md). These are common skills that are not siblings of this pack: Anthropic skills, plugin skills (`plugin:skill`) and user skills in `~/.claude/skills`. Which ones exist differs per machine, so route only to names in the harness's skill listing (or `node scripts/skill-inventory.mjs --installed`). A skill listed here but not installed: use the "With sibling" column instead.

Rule of thumb: the outside skill does the format- or platform-specific work; the sibling in the last column keeps owning the process (intake, debugging, verification).

## Files and office documents (Anthropic skills)

| Task names | Use | With sibling |
|---|---|---|
| Word, .docx, .dotx, tracked changes, a document to print or email | `anthropic-skills:docx` | `copywriting`, `deep-research`, `explaining-visually` |
| PowerPoint, .pptx, .potx, a deck file, speaker notes | `anthropic-skills:pptx` | `positioning`, `copywriting`, `explaining-visually` |
| Excel, .xlsx, .csv to a workbook, formulas, a spreadsheet file | `anthropic-skills:xlsx` | `data-analysis` |
| PDF: read, extract, merge, split, fill a form, create | `anthropic-skills:pdf` | `reading-papers` |
| A doc, page or note with no file format named | `anthropic-skills:docs` (if installed), else the Jarvis or harness artifact | `explaining-visually` |
| Google Docs, Sheets, Drive, Gmail, Calendar | `anthropic-skills:google-workspace` | - |
| Make or package a skill for claude.ai | `anthropic-skills:skill-creator` | `writing-skills` (skills in this pack) |
| Drive Chrome or the desktop | `anthropic-skills:chrome-browser`, `anthropic-skills:computer-use` | `browser-qa` (testing your own app) |
| Tidy or import Claude memory | `anthropic-skills:consolidate-memory`, `anthropic-skills:import-memory` | - |

Ties: `deep-research` (sibling) wins over `anthropic-skills:deep-research` unless the user asks for the Anthropic one.

## Platforms (plugin skills)

| Task names | Use | With sibling |
|---|---|---|
| Vercel deploy, env vars, domains, functions, storage, AI SDK, AI Gateway, Workflow | `vercel:deploy`, `vercel:env`, `vercel:domains`, `vercel:vercel-functions`, `vercel:vercel-storage`, `vercel:ai-sdk`, `vercel:ai-gateway`, `vercel:workflow` (the `vercel:*` skill whose description matches) | `shipping-releases`, `operations-sre`, `building-ai-features` |
| Figma file, design to code, FigJam, Figma slides, design system library | `figma:figma-use`, `figma:figma-design-to-code`, `figma:figma-use-figjam`, `figma:figma-use-slides`, `figma:figma-generate-library` | `ui-taste`, `frontend-architecture` |
| Sentry issue, stack trace, alert, SDK setup | `sentry:sentry-debug-issue`, `sentry:sentry-fix-stack-traces`, `sentry:sentry-create-alert`, `sentry:sentry-get-started` | `systematic-debugging`, `operations-sre` |
| AWS: Bedrock, Lambda, CDK, IAM, costs, SageMaker | the `aws-*` user skill whose description matches (for example aws-serverless, aws-cdk, aws-iam, amazon-bedrock) | `backend-architecture`, `security-hardening` |
| Cloudflare: Workers, wrangler, Durable Objects, Zero Trust | the `cloudflare*`, `wrangler`, `durable-objects` or `workers-best-practices` user skill | `backend-architecture` |
| A YouTube or local video to watch and answer about | `watch:watch` | `tutoring` if the user is learning from it |
| Contracts, NDAs, compliance | `legal:*` skills | - |
| Journal entries, reconciliation, financial statements | `finance:*` skills | `data-analysis` |

## Design, media and writing (user skills)

| Task names | Use | With sibling |
|---|---|---|
| A named visual style: premium agency, minimalist, brutalist, Stitch, "taste" redesign | design-taste-frontend, high-end-visual-design, minimalist-ui, industrial-brutalist-ui, stitch-design-taste, redesign-existing-projects | `ui-taste` first (it picks the direction), then the style skill |
| HeroUI components | heroui-react | `frontend-architecture` |
| UI guideline or a11y audit against the Web Interface Guidelines | web-design-guidelines | `code-review`, `browser-qa` |
| Video, animation render, captions, slideshow | hyperframes (entry point; it routes to its own sub-skills), embedded-captions, slideshow | `copywriting` for the script |
| Generated images, product photos, UGC ads | higgsfield-generate, make-ugc, brandkit | `positioning` |
| Architecture or sequence diagram as HTML | archify | `explaining-visually` |
| Strip AI tone from prose | humanizer | `copywriting` |
| Internet research across social platforms | agent-reach, web-access | `deep-research` |
| Questions about a codebase's structure (graphify-out/ exists) | graphify | `systematic-debugging`, `code-review` |
| Hand work to other agents over Agent Bridge | agent-bridge | `orchestrating-agents` |

User skills that are copies of siblings (same folder name in `~/.claude/skills`) are the same skill: the sibling wins and the copy is shadowed.
