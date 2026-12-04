# Code review: jarvis.yigito.com rebuild (apps/jarvis-site)

Scope: `apps/jarvis-site/**` (about 1,900 lines of source, tests and config), `.github/workflows/site.yml`, the root `package.json` workspaces field. Contract: [brief.md](brief.md), [copy-deck.md](copy-deck.md).

How the panel ran: this harness has no Agent/Task tool, so each reader was a fresh, separate `claude -p` process given the reviewer prompt (`skills/superskill/prompts/reviewer.md`, filled in) with read-only tools. Findings were merged with `skills/code-review/scripts/review-gate.mjs` (12 findings, 0 dropped by the quote check). A fourth fresh reader then re-checked the fixes.

Second-model CLIs were tried and none could run: codex returned 401 (no OpenAI key), gemini has no auth method configured, and opencode's provider token was rejected.

## Pass 1 - spec compliance

PASS after fixes. Two contract gaps were found and fixed:

- [Misunderstood] The safety table did not match `apps/jarvis-daemon/src/security/risk/classify.ts` and `tasks/permission-gate.ts`. The fix:
  - medium auto-approval now says it needs build mode, and covers only file edits and known-safe commands;
  - in-folder file edits are now listed as medium;
  - "outside the folder" is now high for writes only;
  - reads are low only inside the folder.
- [Misunderstood] The voice copy put "Turkish included" and Kokoro in the same sentence. It now says Kokoro has no Turkish voice and names the browser recognition fallback. The facts test enforces this.

Deviation kept on purpose: the brief's demo card said Medium risk for `git push`. `apps/jarvis-daemon/src/security/risk/bash.ts` classifies `git push` as high, so the demo shows High risk with hold to allow.

## Pass 2 - findings and resolution

| Sev | Where | Finding | Status |
|---|---|---|---|
| Critical (gate) | `src/styles/global.css:85` | The ember focus ring was invisible on the ember Skills field (1:1) and about 2:1 on paper. | Fixed. `--focus` is now set per field (ink on light and ember fields, ember on ink, pearl on oxblood). The ring is inset on `.cmd` buttons and tabs, and QA asserts that the ring and its field differ in both schemes. |
| Important | `src/scripts/hero.ts:133`, `src/scripts/page.ts` | Endless hero loop and wire with no pause (WCAG 2.2.2). | Fixed. A "Pause the demo" button (44px, keyboard) stops the hero and the wire, and its state survives a matchMedia re-run. QA checks it. |
| Important | `src/copy.ts:82` | Kokoro and Turkish ambiguity. | Fixed (see Pass 1). |
| Important | `src/copy.ts:105` | The safety table drifted from the classifier. | Fixed (see Pass 1). |
| Important | `.github/workflows/site.yml:11-13` | Checks ran only on push to main, and edits to skills or the copy deck skipped them. | Fixed. `pull_request` was added, the paths now include `skills/*/SKILL.md` and `docs/superskill/site/copy-deck.md`, and the workflow is split into a build job and a deploy job (deploy is never on a PR, and Pages permissions are scoped to deploy). |
| Minor | `src/scripts/copy-button.ts:26` | A failed copy was not announced. | Fixed (`home.copy.failed_announce`). |
| Minor | `src/components/Install.astro:78` | The tab focus ring was clipped by the scrolling tablist. | Fixed (inset ring). |
| Minor | `src/scripts/hero.ts:110` | Lift logic was duplicated. | Fixed (one `lift()`/`transcriptGone()` with a named `GAP`). |
| Minor | `test/site.test.ts:22` | The facts test was thin. | Fixed. It now also pins loopback, deny-default plus hold, whisper.cpp with Turkish, Parakeet English and Kokoro with no Turkish. |
| Minor | `src/copy.ts:102` | The low row overstated what runs. | Fixed ("in the folder"). |

From the re-check reader:

- Fixed: the toggle used both `aria-pressed` and a label swap. It now uses the label only.
- Fixed: the pause state was lost on a matchMedia re-run, and the wire listener leaked.
- Accepted: "Asks your phone" is not qualified for plan mode, which can refuse edits outright. Precision is enough for a landing page, and it is listed as a follow-up.

Gate integrity: no skipped tests, no snapshots and no relaxed thresholds. The facts test was made stricter, not looser.

Follow-ups:

- A plan-mode note on the safety table.
- The og.png render script lives outside the repository (scratchpad).

Readers dispatched: 4 (fresh `claude -p` processes, not Agent-tool subagents: correctness+tests+gate-integrity+clean-code, ux-a11y+performance+security, adversarial, fix re-check; about 1,900 changed lines)
Second model: unavailable (codex 401 no OpenAI key; gemini no auth configured; opencode provider token invalid)
Verdict: APPROVED
