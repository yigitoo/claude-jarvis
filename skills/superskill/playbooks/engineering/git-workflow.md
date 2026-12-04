# Git Workflow

## Purpose / When to use

Keep history readable, work isolated, and nothing destroyed by accident. Every discipline that touches the repo follows this: branches per work order or feature, worktrees for parallel agents, small Conventional Commits, PRs that carry their evidence, and a deliberate finish.

Use when starting work on a work order, running several agents in parallel, committing, opening a PR, finishing a branch, or about to run any command that rewrites or deletes.

**The user's conventions win** (their CLAUDE.md/AGENTS.md, CONTRIBUTING, existing branch and commit style). This playbook is the default when they have none.

## Iron Law

```
NEVER REWRITE OR DESTROY SHARED HISTORY OR UNCOMMITTED WORK WITHOUT THE USER'S EXPLICIT GO-AHEAD.
```

No force-push to shared branches, no `reset --hard` / `clean -f` / `branch -D` / `worktree remove --force` over work that exists nowhere else, no history rewrites - unless the user asked for that exact thing.

## 1. Branches

- Never commit work-order changes directly to `main`/the default branch. Branch first.
- Naming: `<type>/<wo-id>-<slug>` - e.g. `feat/WO-0007-invite-accept`, `fix/WO-0012-double-charge`. Without work orders: `<type>/<slug>`.
- One work order (or one coherent change) per branch. Feature too big for one PR? Stack branches or split work orders (`playbooks/pm/planning.md`).
- Branch from the up-to-date base: `git fetch origin && git switch -c <branch> origin/main`.
- Record `BASE_SHA` (`git rev-parse HEAD`) at the start; reviewers need it.

## 2. Worktrees for parallel agents

When several implementers run at once (FE and BE in parallel after contract freeze), each gets its own worktree so they never stomp on each other's working tree.

1. **Detect existing isolation first.** If `git rev-parse --git-dir` and `git rev-parse --git-common-dir` resolve to different paths (and `git rev-parse --show-superproject-working-tree` prints nothing, i.e. not a submodule), you are already in a worktree - do not nest another.
2. **Prefer the harness's native tool** (e.g. an `EnterWorktree`-style tool or a `--worktree` flag). It owns placement and cleanup; a manual `git worktree add` behind its back creates state it cannot see.
3. **Fallback - manual worktree:**
   ```bash
   git check-ignore -q .worktrees || { echo ".worktrees/" >> .gitignore; git add .gitignore; git commit -m "chore: ignore .worktrees"; }
   git worktree add .worktrees/WO-0007 -b feat/WO-0007-invite-accept origin/main
   cd .worktrees/WO-0007 && <install deps> && <run tests>   # clean baseline before any change
   ```
   The directory must be git-ignored before creation, or its contents end up committed.
4. **Baseline must be green.** Failing tests before you start? Report them and ask; otherwise every later failure is ambiguous.
5. Parallel work orders must not touch the same files. If they do, the PM sequences them instead (`playbooks/pm/orchestration.md`).
6. Ask the user once before creating worktrees if they have not stated a preference. Sandbox refuses `git worktree add`? Say so and work in place, sequentially.

## 3. Commits - Conventional Commits 1.0

```
<type>[optional scope][!]: <description>

[optional body: what and why, wrapped ~72 cols]

[optional footers: BREAKING CHANGE: ..., Refs: WO-0007, Co-authored-by: ...]
```

| Type | Use for | SemVer effect |
|---|---|---|
| `feat` | New user-visible capability | MINOR |
| `fix` | Bug fix | PATCH |
| `feat!` / `fix!` / footer `BREAKING CHANGE:` | Breaking API/behavior change (any type can carry it) | MAJOR |
| `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`, `revert` | Common additional types (from the Angular convention via commitlint); allowed but not mandated by the spec | None unless breaking |

The spec mandates only `feat` and `fix` (and the breaking-change markers); the other types are convention. Scope = module or area: `feat(billing): ...`, `fix(api): ...`.

Rules:

- **Small and atomic**: one logical change per commit, tests included with the code they cover. Commit at each green point of the TDD cycle when it makes a coherent step.
- Description in imperative mood, lower case, no trailing period: `fix(auth): reject expired invite tokens`.
- Body says *why* when it is not obvious; reference the work order (`Refs: WO-0007`).
- Never commit secrets, `.env` files, credentials, local settings, `.superskill/` scratch, or generated artifacts that are git-ignored for a reason. Check `git diff --staged` before every commit.
- Never `--no-verify` to skip hooks unless the user asked. A failing hook is a finding.
- Follow any attribution or trailer rules the user or environment specifies.

## 4. Pull requests

- Open when the work order's DoD is met and verification evidence exists (`playbooks/engineering/verification.md`).
- Title = the Conventional Commit headline of the change. Body from `templates/pr-body.md`: summary, linked work order / PRD, what changed, **check record** (commands + results), screenshots for UI, review verdict, risks and rollback, follow-ups.
- Keep PRs reviewable: aim for a few hundred changed lines; larger needs a reason.
- Draft PR early if others need to see direction; mark ready only with evidence.
- Respond to review per `playbooks/engineering/code-review.md` (verify, then fix or push back; reply in threads).
- Merge strategy: the repo's convention. Default: squash-merge for single-purpose branches (PR title becomes the commit), rebase/merge-commit when the individual commits are meaningful.

## 5. Finishing a branch

1. **Run the full suite on the tree you are about to integrate.** Red -> stop; nothing else happens until it is green.
2. **Confirm the base branch** (from the work order, plan, or upstream). Unsure? Ask - merging into the wrong base is expensive.
3. **Present the options and let the user (or the PM's standing instruction) choose:**
   ```
   Implementation complete and verified. What next?
   1. Merge into <base> locally
   2. Push and open a Pull Request
   3. Keep the branch as-is
   ```
   In orchestrated runs, the user's approved plan usually fixes this (e.g. "PR per work order"); follow it without re-asking.
4. **Execute:**
   - *Merge locally*: switch to base, pull, merge, **re-run tests on the merged result**, then delete the branch with `git branch -d` (lower-case: refuses unmerged work) and remove the worktree.
   - *PR*: `git push -u origin <branch>`, open the PR with the forge CLI (`gh pr create` / `glab mr create`) or the URL the push prints. Keep the worktree for review fixes.
   - *Keep*: report the branch and worktree path.
5. **Discarding work** happens only on an explicit user request, after listing exactly what will be deleted (branch, commits, worktree) and getting a typed confirmation.
6. **Worktree cleanup**: only remove worktrees you created (under `.worktrees/`). If removal is refused because of uncommitted files, show them and ask (commit / move / delete) - never `--force` on your own.

## 6. Destructive-command guard

Treat these as **stop-and-confirm** even when you think they are safe:

| Command family | Why |
|---|---|
| `git push --force` / `-f` / `+ref`, deleting remote branches | Destroys others' history. Never on `main`/default/shared branches. On your own unshared branch, prefer `--force-with-lease` and say so. |
| `git reset --hard`, `git checkout -- <path>`, `git restore`, `git clean -f`, `git stash drop`, `git branch -D`, `git worktree remove --force` | Destroys uncommitted or unmerged work |
| History rewrites (`rebase` of pushed commits, `filter-branch`, `filter-repo`, `reflog expire`) | Breaks every other clone |
| `rm -rf` outside scratch/build dirs | Unrecoverable |
| `DROP TABLE/DATABASE`, `TRUNCATE`, `DELETE` without `WHERE`, `migrate reset`, `dropdb`, `FLUSHALL` | Data loss |
| `terraform destroy`, cloud CLI deletes, `kubectl delete`, `docker system prune` | Infrastructure loss |

A rejected push means the remote moved: fetch, inspect, rebase or merge - do not force.

**Opt-in guard hook.** superskill ships an optional PreToolUse hook (Bash) in the plugin's `hooks/` directory that asks before commands matching conservative patterns like the ones above and denies the catastrophic ones (recursive delete of `/` or home, force-push to the default branch). It is off by default; see the documentation in `hooks/` to enable it. For a hard stop, add permission deny rules in the project's `.claude/settings.json` as well - a pattern-matching hook is best-effort, not a security boundary.

## Checklist

- [ ] On a feature branch (or worktree), not the default branch; `BASE_SHA` recorded.
- [ ] Clean, green baseline before changes.
- [ ] Small Conventional Commits; staged diff checked for secrets and noise.
- [ ] Full suite green on the final tree; evidence in the PR body.
- [ ] Finish option chosen by the user or the approved plan; worktree handled.
- [ ] No destructive command run without explicit confirmation.

## Red flags

| Thought | Reality |
|---|---|
| "Quick fix, I'll commit straight to main" | Branch. It takes five seconds. |
| "Push was rejected, `--force` fixes it" | The remote moved. Investigate. |
| "`reset --hard` to get a clean state" | Check `git status` first - that "noise" may be the only copy of someone's work. |
| "I'll squash everything into one 'wip' commit" | Reviewers and `git bisect` need meaningful steps. |
| "The worktree directory is surely ignored" | `git check-ignore` it. |
| "Tests passed on my branch, merge is safe" | Run them on the merged result. |
| "They obviously want it merged" | Integration is the user's call (or the approved plan's). |
| "`--no-verify`, the hook is flaky" | The hook found something. Fix it or ask. |
| "This old worktree looks stale, delete it" | Only clean up what you created. |

## Outputs

- Feature branches/worktrees per work order, Conventional Commits, PRs with `templates/pr-body.md`.
- Ledger entry in `.superskill/ledger.md` noting branch, base SHA, head SHA and finish choice.

## Related

- `playbooks/pm/orchestration.md` - parallel dispatch and worktrees per agent.
- `playbooks/pm/delivery.md` - release flow, tags, changelog (SemVer 2.0, Keep a Changelog).
- `playbooks/engineering/code-review.md` - review before merge.
- `playbooks/engineering/verification.md` - evidence before PR/merge.
- `templates/pr-body.md` - PR body with check record.

Adapted from obra/superpowers using-git-worktrees and finishing-a-development-branch (MIT) and garrytan/gstack careful/guard (MIT).
