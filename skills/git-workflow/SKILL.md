---
name: git-workflow
description: Use when starting work on a work order or feature, running several agents in parallel on one repo, committing, writing a commit message, opening or updating a PR, finishing or cleaning up a branch or worktree, after a rejected push, or before any command that rewrites history or deletes work (force-push, reset --hard, clean, branch -D).
---

# Git Workflow

## Overview

Keep history readable, work isolated, and nothing destroyed by accident: a branch (or worktree) per work order, small Conventional Commits, PRs that carry their evidence, and a deliberate finish chosen by the user.

**Core principle:** git can undo almost anything except losing work that exists nowhere else. Every destructive command is a question for the user, not a convenience for you.

**The user's conventions win** - their CLAUDE.md/AGENTS.md, CONTRIBUTING, existing branch names and commit style, required trailers. This skill is the default when they have none.

## When to use

- Starting a work order or feature (branch, baseline, `BASE_SHA`).
- Parallel implementers (worktree per agent).
- Every commit and PR.
- Finishing: merge, PR, keep, or (only on request) discard.
- Before any history rewrite or deletion; after a rejected push.

## The Iron Law

```
NEVER REWRITE OR DESTROY SHARED HISTORY OR UNCOMMITTED WORK WITHOUT THE USER'S EXPLICIT GO-AHEAD.
```

No force-push to shared branches, no `reset --hard` / `clean -fd` / `branch -D` / `worktree remove --force` / `stash drop` over work that exists nowhere else, no rebase of pushed commits - unless the user asked for that exact thing, in this session.

## 1. Start: branch and baseline

Checklist (create a todo per item):

- [ ] `git status --porcelain` - dirty tree? Ask: commit, stash, or stop. Never discard.
- [ ] `git fetch origin` and branch from the up-to-date base: `git switch -c feat/WO-0007-invite-accept origin/main`.
- [ ] Naming: `<type>/<wo-id>-<slug>` (`fix/WO-0012-double-charge`); without work orders `<type>/<slug>`.
- [ ] Record `BASE_SHA=$(git rev-parse HEAD)` in the report/ledger - reviewers need it.
- [ ] Install deps and run the full test suite: the **baseline must be green**. Red before you start? Report it and ask; otherwise every later failure is ambiguous.
- [ ] One work order (or one coherent change) per branch. Too big for one PR? Stack branches or split the work order (`writing-plans`).

Never commit work-order changes directly to `main`/the default branch.

## 2. Parallel agents: worktrees

When several implementers run at once (e.g. frontend and backend after the contract freeze), each gets its own worktree so they never share a working tree. Full procedure, detection commands and cleanup rules: `references/worktrees.md`.

The short version:

1. **Detect existing isolation first** - you may already be in a worktree the harness created. Do not nest.
2. **Prefer the harness's native worktree tool** (an `EnterWorktree`-style tool, a `--worktree` flag). It owns placement and cleanup.
3. **Fallback:** `git worktree add .worktrees/WO-0007 -b feat/WO-0007-invite-accept origin/main` - only after `git check-ignore -q .worktrees` confirms the directory is ignored.
4. Green baseline inside the worktree before any change.
5. Parallel work orders must not touch the same files; if they do, the PM sequences them (`orchestrating-agents`).

## 3. Commits - Conventional Commits 1.0.0

```
<type>[optional scope][!]: <description>

[optional body: what and why, wrapped at ~72 columns]

[optional footer(s): BREAKING CHANGE: <what breaks and how to migrate>
                     Refs: WO-0007]
```

| Type | Use for | SemVer effect |
|---|---|---|
| `feat` | New user-visible capability | MINOR |
| `fix` | Bug fix | PATCH |
| `!` after type/scope, or footer `BREAKING CHANGE:` | Breaking API/behavior change (any type) | MAJOR |
| `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`, `revert` | Conventional extras (Angular convention, as used by commitlint's config-conventional) | None unless breaking |

The spec mandates only `feat`, `fix` and the breaking-change markers; the rest are convention. Scope is a module or area: `feat(billing): ...`.

**Rules:**

- **Atomic:** one logical change per commit; tests in the same commit as the code they cover. Commit at coherent green points of the TDD cycle.
- **Description:** imperative mood, lower case, no trailing period, about 50-72 characters: `fix(auth): reject expired invite tokens`.
- **Body** says *why* when the diff does not make it obvious; reference the work order.
- **Check what you stage:** `git add -p` or explicit paths, then `git diff --staged` before every commit. Never commit secrets, `.env*`, credentials, local settings (`.claude/settings.local.json`), `.superskill/` scratch, build output, or anything git-ignored for a reason.
- **Never `--no-verify`** unless the user asked. A failing hook is a finding - fix it or report it.
- **Follow attribution rules** the user or environment specifies (e.g. `Co-Authored-By:` trailers).
- **Commit only when the workflow calls for it** - the user's instructions, the approved plan, or an orchestrated work order. When in doubt, ask.

Good vs bad:

```
BAD   updated stuff
BAD   Fix: Fixed the bug in the invoice code.
BAD   wip
GOOD  fix(billing): build month boundaries in the account timezone

      Invoices created after 19:00 on the last day of the month in UTC-5
      fell into the next month because boundaries used server-local time.

      Refs: WO-0031
GOOD  feat(api)!: return 404 instead of 200 with null for unknown projects

      BREAKING CHANGE: clients that checked for `null` must handle 404.
```

## 4. Pull requests

- Open when the work order's definition of done is met and verification evidence exists (`verification-before-completion`). A draft PR is fine earlier to show direction.
- **Title** = the Conventional Commit headline of the change. **Body** from `../superskill/templates/pr-body.md`: summary, links (WO, PRD, contract), changes, acceptance criteria, **check record** (commands actually run on the final commit + results), screenshots for UI, review verdict, risks and rollback, follow-ups.
- Keep PRs reviewable: a few hundred changed lines; larger needs a reason in the body.
- Create with the forge CLI: `gh pr create --base main --title "..." --body-file pr.md` (or `glab mr create`), or the URL the push prints.
- Review responses follow `code-review` Part 3: verify, then fix or push back; reply in the inline thread.
- Merge strategy is the repo's convention. Default: squash-merge single-purpose branches (PR title becomes the commit); merge or rebase-merge when individual commits are meaningful.

## 5. Finishing a branch

Full procedure: `references/finishing-a-branch.md`. Essentials:

1. **Full suite green on the tree you are about to integrate.** Red -> stop; nothing else happens.
2. **Confirm the base branch** (work order, plan, upstream). Unsure? Ask.
3. **Present exactly these options** unless the approved plan already fixed the choice:
   ```
   Implementation complete and verified. What next?
   1. Merge into <base> locally
   2. Push and open a Pull Request
   3. Keep the branch as-is
   ```
4. **Execute:** merge -> re-run tests on the merged result, then `git branch -d` (lower-case `-d` refuses unmerged work) and remove your worktree. PR -> push, create, keep the worktree for review fixes. Keep -> report branch and path.
5. **Discard** only on an explicit request, after listing exactly what will be deleted and receiving the typed word `discard`.
6. Record branch, `BASE_SHA`, `HEAD_SHA` and the finish choice in `.superskill/ledger.md`.

## 6. Destructive commands: stop and confirm

| Command family | Why it needs the user |
|---|---|
| `git push --force` / `-f` / `+ref`, deleting remote branches | Destroys others' history. Never on `main`/default/shared branches. On your own unshared branch use `--force-with-lease` and say so. |
| `git reset --hard`, `git checkout -- <path>`, `git restore <path>`, `git clean -f[dx]`, `git stash drop/clear`, `git branch -D`, `git worktree remove --force` | Destroys uncommitted or unmerged work |
| Rebase of pushed commits, `filter-branch`, `filter-repo`, `reflog expire`, `gc --prune=now` | Breaks every other clone; removes the safety net |
| `rm -rf` outside scratch/build dirs | Unrecoverable |
| `DROP TABLE/DATABASE`, `TRUNCATE`, `DELETE` without `WHERE`, `migrate reset`, `dropdb`, `FLUSHALL` | Data loss |
| `terraform destroy`, cloud CLI deletes, `kubectl delete`, `docker system prune -a --volumes` | Infrastructure loss |

**A rejected push means the remote moved:** `git fetch`, inspect `git log HEAD..origin/<branch>`, then rebase (unpushed local commits) or merge. Do not force.

**Recovering:** before any risky operation note `git rev-parse HEAD`; `git reflog` finds lost commits for a while (default expiry 90 days for reachable entries, 30 for unreachable), but never uncommitted changes.

### Enabling the superskill guard (optional seatbelt)

The superskill plugin ships an opt-in `PreToolUse` hook, `hooks/guard.mjs`, that denies catastrophic commands (recursive delete of `/` or home, `mkfs`, raw `dd` to disks) and asks before risky ones (force-push to `main`/`master`, `reset --hard`, `clean -fd`, `DROP`/`TRUNCATE`, `kubectl delete`, `terraform destroy`). It is off by default; plugin hooks cannot be toggled from settings, so you register a copy:

1. Find the installed plugin's script (Claude Code keeps plugins under `~/.claude/plugins/`):
   ```bash
   find ~/.claude/plugins -path '*superskill*' -name guard.mjs 2>/dev/null
   ```
2. Copy it into the project (commit it so the team gets it) or into `~/.claude/hooks/` (just you):
   ```bash
   mkdir -p .claude/hooks && cp <path-from-step-1> .claude/hooks/superskill-guard.mjs
   ```
3. Register it in `.claude/settings.json` (merge into an existing `hooks` object):
   ```json
   {
     "hooks": {
       "PreToolUse": [
         { "matcher": "Bash",
           "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/superskill-guard.mjs\"", "timeout": 10 }] }
       ]
     }
   }
   ```
4. Check with `/hooks`, and test: `node .claude/hooks/superskill-guard.mjs --test "git push --force origin main"` prints an `ask` decision.
5. Modes via env `SUPERSKILL_GUARD`: `tiered` (default: deny catastrophic, ask risky), `ask`, `deny`, `off`.

A pattern-matching hook is a seatbelt, not a sandbox. For hard guarantees add `permissions.deny` rules (e.g. `"Bash(git push --force *)"`) to settings as well. Full details are in the plugin's `hooks/README.md`.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Quick fix, I'll commit straight to main" | Branch. It takes five seconds. |
| "Push was rejected, `--force` fixes it" | The remote moved. Fetch and look. |
| "`reset --hard` to get a clean state" | Check `git status` - that "noise" may be someone's only copy. |
| "One big 'wip' commit is fine" | Reviewers and `git bisect` need meaningful steps. |
| "The worktree directory is surely ignored" | `git check-ignore` it, or you commit the whole tree. |
| "`git worktree add` is quicker than finding the native tool" | The harness cannot see or clean up what it did not create. |
| "Tests passed on my branch, merge is safe" | Run them on the merged result. |
| "They obviously want it merged" | Integration is the user's call (or the approved plan's). |
| "`--no-verify`, the hook is flaky" | The hook found something. Fix it or ask. |
| "That old worktree looks stale, delete it" | Clean up only what you created. |
| "'Yeah, get rid of it' counts as confirmation" | Only the typed confirmation authorizes discarding work. |

## Red flags - STOP

- About to commit on `main`/the default branch.
- About to run anything in the destructive table without an explicit request in this session.
- `git add .` / `git add -A` without reading `git status` and `git diff --staged` first.
- A staged file named `.env*`, `*.pem`, `*credentials*`, `settings.local.json`.
- Merging without a green run on the merged tree.
- Creating a worktree inside a worktree.

## Quick reference

| Task | Command |
|---|---|
| New branch | `git fetch origin && git switch -c feat/WO-0007-slug origin/main` |
| Base / head | `git merge-base origin/main HEAD`, `git rev-parse HEAD` |
| Stage carefully | `git add -p`; `git diff --staged` |
| Amend last unpushed commit | `git commit --amend` (never after push without the user's OK) |
| Update branch | `git fetch && git rebase origin/main` (unpushed) or `git merge origin/main` (pushed) |
| Safe force on own branch | `git push --force-with-lease` (say so) |
| Find the bad commit | `git bisect start <bad> <good> && git bisect run <test cmd>` |
| Recover a lost commit | `git reflog`, then `git branch rescue <sha>` |
| PR | `git push -u origin <branch> && gh pr create --base <base> --body-file pr.md` |

## Integration

- **Before:** `writing-plans` (one work order per branch), `orchestrating-agents` (who runs in parallel).
- **During:** `test-driven-development` (commit at green), `systematic-debugging` (bisect).
- **Before finishing:** `verification-before-completion`, `code-review`.
- **After:** `shipping-releases` (tags, SemVer 2.0.0, Keep a Changelog).
- **Shared assets:** `../superskill/templates/pr-body.md`, `.superskill/ledger.md` (`../superskill/templates/ledger.md`).
- **References:** `references/worktrees.md`, `references/finishing-a-branch.md`.

Adapted from obra/superpowers using-git-worktrees and finishing-a-development-branch (MIT) and garrytan/gstack careful/guard (MIT).
