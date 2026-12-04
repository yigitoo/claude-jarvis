# Finishing a branch

Part of `git-workflow`. Use when a work order or feature is implemented, verified and reviewed, and the branch has to be integrated, handed off as a PR, kept, or (only on explicit request) discarded.

**Core principle:** verify -> detect environment -> confirm base -> present options -> execute the user's choice -> clean up only what you own.

## Step 1 - Verify on the tree you will integrate

Run the project's full suite, build and type check (`verification-before-completion`). Failing?

```
Tests failing (3 failures). Must fix before completing:
<failure output>
```

Stop. The menu comes only after a green run.

## Step 2 - Detect the environment (capture now, before any `cd`)

```bash
GIT_DIR=$(cd "$(git rev-parse --git-dir)" && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" && pwd -P)
WORKTREE_PATH=$(git rev-parse --show-toplevel)
BRANCH=$(git branch --show-current)
MAIN_ROOT=$(git -C "$GIT_COMMON/.." rev-parse --show-toplevel)
```

| State | Menu | Cleanup |
|---|---|---|
| Normal checkout (`GIT_DIR == GIT_COMMON`) | 3 options | No worktree |
| Linked worktree, named branch | 3 options | Only if under `.worktrees/` or `worktrees/` |
| Linked worktree, detached HEAD | 2 options (no local merge) | Harness-managed: leave it |

## Step 3 - Confirm the base branch

The base is what this work forked from: named in the work order or plan, or the branch's upstream. Not certain? Ask: "This branch split from `main` - correct?" Merging into the wrong base is expensive to undo.

## Step 4 - Present the options

If the approved plan already fixed the finish (e.g. "PR per work order"), follow it without asking. Otherwise present exactly:

```
Implementation complete and verified (<N> tests passing, build ok).
1. Merge into <base> locally
2. Push and open a Pull Request
3. Keep the branch as-is
Which option?
```

Detached HEAD:

```
Implementation complete. You're on a detached HEAD (harness-managed workspace).
1. Push as a new branch and open a Pull Request
2. Keep as-is
Which option?
```

Do not add a "discard" option. Wait for the answer.

## Step 5 - Execute

### Option 1 - Merge locally

```bash
cd "$MAIN_ROOT"
git switch <base> && git pull --ff-only
git merge --no-ff <branch>        # or the repo's convention
<full test command>               # on the MERGED result
```

Merged result red? Stop. Leave branch and worktree in place and investigate (`systematic-debugging`) - nothing is pushed, so it is recoverable (`git merge --abort` before committing, or `git reset --hard ORIG_HEAD` with the user's OK after).

Green -> clean up the worktree (step 6), then `git branch -d <branch>`. Push the base only if the user asked.

### Option 2 - Push and open a PR

```bash
git push -u origin <branch>
# detached HEAD: git push origin HEAD:refs/heads/<new-branch>
gh pr create --base <base> --title "<conventional headline>" --body-file pr.md
```

Body from `../superskill/templates/pr-body.md` with the check record from step 1. Report the PR URL. **Keep the worktree** - review fixes happen there.

### Option 3 - Keep

Report: "Keeping branch `<branch>`; worktree at `<path>`." Do nothing else.

### Discard (only when the user asks for it in so many words)

```
This permanently deletes:
- Branch <name> (commits: <git log --oneline base..branch>)
- Worktree at <path> (including uncommitted files: <list or none>)
Type 'discard' to confirm.
```

Only the typed word authorizes it. Then from `$MAIN_ROOT`: remove the worktree (step 6), `git branch -D <branch>`. If the branch was pushed, ask separately before `git push origin --delete <branch>`.

## Step 6 - Clean up the workspace

Runs for option 1 and confirmed discards only. Run from `$MAIN_ROOT`, using values captured in step 2.

- Normal checkout: nothing to remove.
- `WORKTREE_PATH` under `.worktrees/` or `worktrees/` (you created it): `git worktree remove "$WORKTREE_PATH" && git worktree prune`.
- Anything else: the harness owns it - leave it, or use the harness's exit tool.
- Removal refused? Show `git -C "$WORKTREE_PATH" status --porcelain -uall` and ask: commit, move to the main checkout, or delete. Never `--force` on your own.

## Step 7 - Record

Append to `.superskill/ledger.md`: work order, branch, `BASE_SHA`, `HEAD_SHA` (and merge commit or PR URL), finish option, date.

## Quick reference

| Option | Merge | Push | Keep worktree | Delete branch |
|---|---|---|---|---|
| 1 Merge locally | yes | only if asked | no | `-d` after green merged tests |
| 2 PR | no | yes | yes | no |
| 3 Keep | no | no | yes | no |
| Discard (explicit request) | no | no | no | `-D` after typed confirmation |

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Tests passed earlier this session" | A green run proves only the tree it ran on. Rerun on this one. |
| "They obviously want it merged" | Present the menu (or follow the plan). |
| "They seem done - I'll offer to discard it" | Discard exists only as a response to an explicit request. |
| "The PR is up, the worktree is clutter now" | Review fixes happen there. It stays. |
| "Merged result failure is probably flaky" | A red merged result stops everything. Investigate. |
| "The base is obviously main" | Confirm. Release branches exist. |
| "Push rejected - force it" | The remote moved. Fetch, inspect, integrate. |

Adapted from obra/superpowers finishing-a-development-branch (MIT).
