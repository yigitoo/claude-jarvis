# Git workflow

**Purpose:** keep history readable, work isolated, releases traceable and nothing irreversible done by accident.
**Owner:** every implementer; the PM owns branch finishing and releases.
**Adapted from:** obra/superpowers `using-git-worktrees` and `finishing-a-development-branch`, gstack `/careful` and `/ship` ideas (MIT) - see `NOTICE.md`.

## When to use

Starting a work order or feature branch, committing, opening a PR, finishing a branch, tagging a release, and any time a command could destroy work.

## The Iron Law

```
NEVER DESTROY WORK YOU CANNOT RESTORE
```

No force-push to shared branches, no `reset --hard` / `clean -fdx` over uncommitted work, no history rewrites on branches others use, without the user's explicit OK.

## Branches and worktrees

- The user's conventions win (trunk-based, GitFlow, naming). Otherwise:
  - `main` is always releasable; work happens on short-lived branches: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, or `wo/WO-0007-<slug>`
  - One work order -> one branch (or one commit series on the feature branch for S work)
- **Worktrees for parallel agents.** When several implementers run at once (FE || BE), give each its own worktree so they never share a working tree:
  ```bash
  git worktree add ../<repo>-wo-0007 -b wo/WO-0007-orders-api
  # ...work, commit...
  git worktree remove ../<repo>-wo-0007        # after merge
  ```
  Put worktrees outside the repo or in a git-ignored folder (e.g. `.worktrees/`, add it to `.gitignore` first). Run the project setup (install, env file copy) and a baseline test run in each new worktree before starting - a red baseline is reported, not ignored.
- Claude Code subagents can also run with `isolation: worktree`.

## Commits - Conventional Commits 1.0

```
<type>[optional scope][!]: <description>

[optional body: why, not what]

[optional footer(s): BREAKING CHANGE: ..., Refs: WO-0007]
```

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- `!` after type/scope or a `BREAKING CHANGE:` footer marks a breaking change
- One logical change per commit; tests in the same commit as the code they cover (or a preceding `test:` commit in TDD)
- Reference the work order in the footer: `Refs: WO-0007`
- Stage explicit paths (`git add src/orders tests/orders`), never blind `git add -A` in a dirty tree; check `git status` and `git diff --staged` before committing
- Never commit secrets, `.env`, credentials, large binaries, build output

## Versioning - SemVer 2.0.0

`MAJOR.MINOR.PATCH`: MAJOR for incompatible public API changes, MINOR for backward-compatible features, PATCH for backward-compatible fixes. Pre-releases `1.2.0-rc.1`. While `0.y.z`, anything may change. Conventional Commits map to it: `fix` -> patch, `feat` -> minor, breaking -> major. Changelog follows Keep a Changelog (Added / Changed / Deprecated / Removed / Fixed / Security), owned by the PM ([../pm/delivery.md](../pm/delivery.md)).

## Pull requests

1. Rebase or merge the base branch in; re-run the full check suite ([verification.md](verification.md))
2. Push the branch; open a PR with the body from `../../templates/pr-body.md`: summary, linked PRD/work orders, screenshots, **check record** (commands + results), risk and rollback
3. Review: task reviews already done per work order; whole-branch panel review before merge ([code-review.md](code-review.md))
4. Merge strategy: the repo's convention; default squash for small PRs, merge commit for multi-work-order branches whose commits are clean

## Finishing a branch

When the work is verified, present the options instead of picking silently:

1. **Merge locally** into the base branch and delete the feature branch
2. **Push and open a PR** (default when a remote and review process exist)
3. **Keep the branch** as is for later
4. **Discard** - only after the user types an explicit confirmation; list the commits that will be lost first

Then clean up worktrees for options 1 and 4. Never delete a branch with unmerged commits without that confirmation.

## Destructive-command caution

Ask the user before running any of these (unless they target throwaway scratch like `/tmp`):

| Category | Examples |
|---|---|
| History / work loss | `git push --force` (incl. `--force-with-lease`) to shared branches, `git reset --hard`, `git clean -fdx`, `git checkout -- .`, `git stash drop`, `git branch -D`, `filter-branch` |
| Files | `rm -rf` outside scratch, `find ... -delete`, `rsync --delete` |
| Databases | `DROP TABLE/DATABASE`, `TRUNCATE`, `DELETE` without `WHERE`, `prisma migrate reset`, `dropdb`, `FLUSHALL` |
| Infra | `terraform destroy`, `kubectl delete`, cloud CLI deletes, `docker system prune` |

The superskill plugin ships an **opt-in guard hook** (`hooks/` in the plugin, documented in its README) that blocks these patterns via a PreToolUse check on Bash. It is a safety net, not permission: the rule above applies whether or not the hook is enabled.

## Checklist

- [ ] Working on a branch/worktree, not directly on `main` (unless the user's workflow says so)
- [ ] Baseline tests green (or failures reported) before starting
- [ ] Commits follow Conventional Commits and reference the work order
- [ ] No secrets or generated junk staged
- [ ] Full checks re-run after the last rebase/merge
- [ ] PR body has the check record and rollback plan
- [ ] Branch finished with an explicit option; worktrees cleaned up

## Red flags

| Thought | Reality |
|---|---|
| "I'll just force-push, it's my branch" | Is anyone else on it? Is it the PR others reviewed? Ask. |
| "`git add .` is faster" | It sweeps in `.env`, dumps and build output. |
| "Reset --hard to get a clean state" | Stash or commit first; reset destroys uncommitted work. |
| "Two agents can share this checkout" | They will overwrite each other. Use worktrees. |
| "Version bump can wait" | Releases without versions and changelogs can't be traced or rolled back. |

## Links

[verification.md](verification.md) | [code-review.md](code-review.md) | [../pm/orchestration.md](../pm/orchestration.md) | [../pm/delivery.md](../pm/delivery.md) | [../backend/operations.md](../backend/operations.md)
