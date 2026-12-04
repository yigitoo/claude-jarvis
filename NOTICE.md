# Notice

This repository (Jarvis and the superskill skill) is MIT-licensed (see [LICENSE](LICENSE)). It adapts ideas, structure and some short passages from two MIT-licensed projects and embeds a module by the same author. Material was rewritten in superskill's voice and re-organized around superskill's product-studio model (PM lead, work orders, gates); files that borrow carry a one-line "Adapted from ..." note at the bottom. The upstream license texts are reproduced below, as their licenses require.

## obra/superpowers - Copyright (c) 2025 Jesse Vincent - MIT

https://github.com/obra/superpowers

| superpowers skill | Adapted into (paths under `skills/superskill/`) |
|---|---|
| `using-superpowers` | `SKILL.md` entry rules ("route before you act") and the red-flags rationalization tables |
| `brainstorming` | `playbooks/pm/intake.md` - look before you ask, one question at a time, 2-3 approaches with a recommendation, short design doc, approval |
| `writing-plans` | `playbooks/pm/planning.md` - plan header, right-sized tasks with files, interfaces and checkbox steps |
| `subagent-driven-development` (+ its implementer and reviewer prompts) | `playbooks/pm/orchestration.md`, `prompts/*-implementer.md`, `prompts/reviewer.md` - fresh subagent per task, ledger, spec + quality review, capped fix loop, "do not trust the report", DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT |
| `dispatching-parallel-agents`, `executing-plans` | `playbooks/pm/orchestration.md` - parallel dispatch of independent work orders |
| `test-driven-development` | `playbooks/engineering/tdd.md` - the Iron Law, red-green-refactor |
| `systematic-debugging` | `playbooks/engineering/debugging.md` - root cause first, four phases, "three failed fixes: question the architecture" |
| `verification-before-completion` | `playbooks/engineering/verification.md` - no completion claims without fresh evidence |
| `requesting-code-review`, `receiving-code-review` | `playbooks/engineering/code-review.md` |
| `using-git-worktrees`, `finishing-a-development-branch` | `playbooks/engineering/git-workflow.md` |
| plugin layout, SessionStart hook | `.claude-plugin/`, `hooks/` |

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

## garrytan/gstack - Copyright (c) 2026 Garry Tan - MIT

https://github.com/garrytan/gstack

| gstack skill / doc | Adapted into (paths under `skills/superskill/` unless noted) |
|---|---|
| `office-hours` | `playbooks/pm/intake.md`, `playbooks/pm/discovery.md` - challenge the premise, find the better product inside the request |
| `autoplan`, `plan-ceo-review`, `plan-eng-review`, `plan-design-review`, `plan-devex-review` | `playbooks/pm/plan-review.md`, `prompts/plan-reviewer.md` - multi-lens plan review that brings only taste and scope calls to the user, wired into Gate B |
| `review` (and the review panel) | `playbooks/engineering/code-review.md` - specialist lenses, AUTO-FIXED vs ASK classification |
| `qa`, `qa-only` | `playbooks/engineering/qa.md` - real-browser QA, regression test per bug |
| `ship`, `document-release`, `land-and-deploy`, `canary`, `benchmark`, `build-check`, `retro` | `playbooks/pm/delivery.md`, `playbooks/backend/operations.md`, `templates/pr-body.md` (evidence "receipt"), `templates/retro.md` |
| `careful`, `guard` | `hooks/` (repo root) - opt-in destructive-command guard |
| `ETHOS.md` | `docs/PHILOSOPHY.md` - measure, delete what loses, keep passive context small |

superskill does not include gstack's browser daemon, binaries or any material gstack itself derived from third parties.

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

## yigitoo/ui-taste - Copyright (c) 2026 Yiğit Gümüş - MIT

https://github.com/yigitoo/ui-taste

Embedded as `skills/superskill/playbooks/frontend/ui-taste/` (its `SKILL.md` renamed to `GUIDE.md`, frontmatter removed). Same author and license as superskill. ui-taste does not bundle or redistribute the code of the UI libraries it describes; those keep their own licenses - see `skills/superskill/playbooks/frontend/ui-taste/references/licensing.md`.

## Ideas and inspiration (no code reused)

- [garrytan/gbrain](https://github.com/garrytan/gbrain) (MIT) - the idea of a Markdown "brain" (pages with frontmatter and wikilinks) shared across assistants, used by the Jarvis daemon's brain. Idea only; no gbrain code or text is included.
- [hsynozdamar-byte/open-playgrounds](https://github.com/hsynozdamar-byte/open-playgrounds) and [anomalyco/hex](https://github.com/anomalyco/hex) - inspiration for controlling coding agents remotely and for local voice input. No code is included.

## Standards

Standards cited in the playbooks (OWASP, OpenAPI, IETF RFCs, W3C WCAG, DORA, Conventional Commits, SemVer, Keep a Changelog and others) are referenced and summarized, not reproduced. They belong to their respective owners.
