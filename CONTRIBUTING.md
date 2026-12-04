# Contributing

Thanks for helping make Jarvis and superskill better. This monorepo holds the superskill skill (`skills/superskill`), the Jarvis daemon (`apps/jarvis-daemon`), the Jarvis app (`apps/jarvis-app`) and their shared wire contract (`packages/protocol`). Issues and pull requests are welcome.

## Good contributions

- **Fact updates.** A standard shipped a new version (OWASP, OpenAPI, WCAG, DORA, ...) or a tool changed. Link the source in the PR.
- **Better judgment.** A rule, checklist item or red flag that produces better outcomes, with a short rationale or a before/after transcript.
- **Sharper skills.** Shorter is better. If you can say the same thing in half the words, do.
- **Templates and examples.** Improvements to `templates/` or a new end-to-end example under `examples/`.
- **Scripts.** Fixes or features for `scripts/*.mjs` - they must stay zero-dependency (Node 18+ standard library only) and non-destructive by default.

## Rules

1. **Verify, don't recall.** Cite versions and facts from the source (spec, official docs, changelog). No version numbers from memory.
2. **Keep the router lean.** `skills/superskill/SKILL.md` is injected into every session and is capped at 600 words. Every other skill's description is loaded every session too: triggers and symptoms only, ideally 300 characters or fewer, never a workflow summary.
3. **Skill shape and size.** Follow `skills/writing-skills/references/pack-conventions.md`. Aim for under 500 words per `SKILL.md`; the hard limit is 20,000 bytes; there is no minimum. Depth goes into `references/`. An Iron Law is reserved for the discipline skills listed there; other skills state a plain "Core rule".
4. **Plain ASCII punctuation** in skill files (`-` not em dashes, `->` not arrows). They are read by many tools.
5. **Paths are relative to the skill directory** inside skill files (`test-driven-development`, `templates/work-order.md`).
6. **Attribute borrowed material.** Short adapted passages from MIT projects are fine; add an "Adapted from ..." line at the bottom of the file and update [NOTICE.md](NOTICE.md). Don't copy large chunks of anyone's docs.
7. **Stack-agnostic backend.** Principles and decision matrices first; examples may lean TypeScript but must not assume it.
8. **The protocol is a frozen contract.** Changes to `packages/protocol` are additive only in v1; a breaking change means `/v2` and an ADR. Daemon and app changes ship with tests.
9. **Earn its place.** Skill changes follow [ETHOS.md](ETHOS.md): say what evidence a change rests on, and label anything unmeasured as unmeasured.
10. **The ui-taste skill** (`skills/ui-taste/`) is maintained upstream at [yigitoo/ui-taste](https://github.com/yigitoo/ui-taste). Send UI library changes there; they are synced here.

## Local checks

These mirror CI (`.github/workflows/check.yml`):

```bash
bash -n install.sh
for f in $(git ls-files '*.mjs'); do node --check "$f"; done
node scripts/check-skills.mjs                      # skill descriptions, sizes, stale paths, routing coverage
node scripts/check-links.mjs                       # internal markdown links
node --test skills/                                # skill script tests (zero-dependency)
node skills/superskill/scripts/board.mjs --root examples/saas-waitlist
./install.sh --dir "$(mktemp -d)/skills" --agents  # install from your clone into a throwaway dir
npm install && npm run typecheck && npm test       # Jarvis workspaces (daemon, app, protocol)
```

## Commits and releases

- Commit messages follow [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `docs:`, ...).
- Versions follow [SemVer 2.0](https://semver.org/). Add an entry under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
- Releases: bump `version` in `.claude-plugin/plugin.json` and `marketplace.json`, move the changelog entries, tag `vX.Y.Z`. CI attaches `superskill.skill` (a zip of `skills/superskill`) to the GitHub release.
