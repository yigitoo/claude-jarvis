# Contributing

Thanks for helping superskill run better product teams.

## Good contributions
- **Standards updates**: a standard moved (OWASP, OpenAPI, WCAG, DORA, Core Web Vitals...). Link the official source.
- **Sharper playbooks**: a step, checklist item or red flag that measurably improves outcomes, with a short rationale or a before/after transcript.
- **New stacks** in `playbooks/backend/stack-selection.md` or new markers in `scripts/detect-stack.mjs`.
- **Templates** that real teams use, kept lean.
- **Bug fixes** in scripts and hooks, with a reproduction.

## Rules
1. Verify facts and versions against official sources; never from memory. Cite them.
2. Keep `SKILL.md` lean - it is always loaded. Details belong in playbooks, which load on demand.
3. Each playbook keeps the shape: purpose, when to use, Iron Law (if any), process, checklists, red flags, outputs, links. 80-250 lines.
4. Scripts stay dependency-free (Node 18+), read-only unless a flag or the command name says otherwise, and idempotent.
5. Plain ASCII punctuation in skill files where practical.
6. Don't copy large chunks of other projects. Adapted MIT material gets a row in `NOTICE.md`.
7. `playbooks/frontend/ui-taste/` mirrors [yigitoo/ui-taste](https://github.com/yigitoo/ui-taste) - send UI-taste changes there first.

## Local checks
```bash
for f in $(git ls-files '*.mjs'); do node --check "$f"; done
bash -n install.sh
node skills/superskill/scripts/board.mjs --project examples/shiftly --check
claude plugin validate .        # if you have Claude Code
```
CI (`.github/workflows/check.yml`) also smoke-tests the scripts, the hooks and every internal link.

## Commits and releases
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat(pm): ...`, `fix(scripts): ...`). Update `CHANGELOG.md`. Release by publishing a GitHub release `vX.Y.Z` from `main`; CI attaches `superskill.skill`. Bump `version` in `.claude-plugin/plugin.json` with every release.
