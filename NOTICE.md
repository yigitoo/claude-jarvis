# Notices

superskill is MIT-licensed (see [LICENSE](LICENSE)). It adapts ideas, structure and some short passages from the MIT-licensed projects below. Adapted text was rewritten for superskill's operating model; no source files were copied wholesale. Their license texts are reproduced in full as their licenses require.

## obra/superpowers - Copyright (c) 2025 Jesse Vincent - MIT

https://github.com/obra/superpowers

Adapted into superskill:

| superpowers skill | superskill file(s) |
|---|---|
| `using-superpowers` (entry rules, red-flag rationalization tables) | `skills/superskill/SKILL.md` sections 0 and 9 |
| `brainstorming` (look before you ask, one question at a time, 2-3 approaches, design doc, approval) | `playbooks/pm/intake.md` |
| `writing-plans` (plan header, right-sized tasks with files and interfaces, TDD steps) | `playbooks/pm/planning.md`, `templates/work-order.md` |
| `subagent-driven-development`, `executing-plans`, `dispatching-parallel-agents` (fresh subagent per task, ledger, two-stage review, fix loop, status vocabulary) | `playbooks/pm/orchestration.md`, `prompts/*-implementer.md`, `prompts/reviewer.md`, `templates/ledger.md`, `templates/report.md` |
| `test-driven-development` (Iron Law, red-green-refactor) | `playbooks/engineering/tdd.md` |
| `systematic-debugging` (Iron Law, four phases, three failed fixes rule) | `playbooks/engineering/debugging.md` |
| `verification-before-completion` (Iron Law, gate function, claim -> evidence table) | `playbooks/engineering/verification.md` |
| `requesting-code-review`, `receiving-code-review` | `playbooks/engineering/code-review.md` |
| `using-git-worktrees`, `finishing-a-development-branch` | `playbooks/engineering/git-workflow.md` |
| Plugin packaging, SessionStart hook pattern | `.claude-plugin/`, `hooks/hooks.json`, `hooks/session-start.mjs` |

## garrytan/gstack - Copyright (c) 2026 Garry Tan - MIT

https://github.com/garrytan/gstack

Adapted into superskill:

| gstack skill / doc | superskill file(s) |
|---|---|
| `/office-hours` (challenge the premise, find the better product inside the request) | `playbooks/pm/intake.md`, `playbooks/pm/discovery.md` |
| `/autoplan`, `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/plan-devex-review` (multi-lens plan review, one batched approval) | `playbooks/pm/plan-review.md`, `prompts/plan-reviewer.md` |
| `/review` and the review panel (specialist lenses, auto-fix vs ask) | `playbooks/engineering/code-review.md` |
| `/qa` (real-browser QA, regression test, re-verify) | `playbooks/engineering/qa.md` |
| `/ship`, `/land-and-deploy`, `/canary`, `/document-release`, `/retro` (evidence-carrying PR, release flow, retro) | `playbooks/pm/delivery.md`, `templates/pr-body.md`, `templates/retro.md` |
| `/careful` (destructive-command guardrails) | `hooks/guard.mjs` (re-implemented, opt-in) |
| `ETHOS.md` (measure, delete what loses, small passive context) | `docs/PHILOSOPHY.md`, the lean `SKILL.md` design |

## yigitoo/ui-taste - Copyright (c) 2026 Yiğit Gümüş - MIT

https://github.com/yigitoo/ui-taste - embedded as `skills/superskill/playbooks/frontend/ui-taste/` (its `SKILL.md` renamed to `GUIDE.md`). ui-taste does not bundle any UI library code; see its `references/licensing.md` for the libraries it recommends and their licenses.

## Standards referenced (not redistributed)

OWASP Top 10:2025, OWASP ASVS 5.0.0, OWASP Top 10 for LLM Applications 2025, OpenAPI 3.1/3.2, RFC 9457, WCAG 2.2, Core Web Vitals, DORA metrics, OpenTelemetry, Conventional Commits 1.0.0, Semantic Versioning 2.0.0, Keep a Changelog. These are cited by name and link; their texts belong to their authors.

---

## License texts

### superpowers

```text
MIT License

Copyright (c) 2025 Jesse Vincent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### gstack

```text
MIT License

Copyright (c) 2026 Garry Tan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
