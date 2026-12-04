# Worktrees for isolated and parallel work

Part of `git-workflow`. Use when starting feature work that needs isolation from the current checkout, or when several agents implement work orders in parallel on one repository.

**Core principle:** detect existing isolation first, then use the harness's native tool, then fall back to `git worktree`. Never fight the harness.

## Step 0 - Detect existing isolation

```bash
GIT_DIR=$(cd "$(git rev-parse --git-dir)" && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" && pwd -P)
SUPER=$(git rev-parse --show-superproject-working-tree 2>/dev/null)
BRANCH=$(git branch --show-current)
echo "git-dir=$GIT_DIR common=$GIT_COMMON superproject=${SUPER:-none} branch=${BRANCH:-DETACHED}"
```

| Result | Meaning | Action |
|---|---|---|
| `GIT_DIR != GIT_COMMON` and no superproject | Already in a linked worktree | Do not create another. Go to setup (step 2). |
| ...and `BRANCH` empty | Detached HEAD in a harness-managed worktree | Work here; a branch is created at finish time (`finishing-a-branch.md`) |
| `GIT_DIR != GIT_COMMON` and a superproject path | A submodule, not a worktree | Treat as a normal checkout |
| `GIT_DIR == GIT_COMMON` | Normal checkout | Step 1 |

Report what you found: "Already in an isolated workspace at `<path>` on branch `<name>`."

## Step 1 - Create the workspace

### Consent

If the user has not stated a preference (CLAUDE.md, the plan, an earlier answer), ask once: "Set up an isolated worktree for this work? It keeps your current branch untouched." Honor a declared preference without asking. Declined -> work in place, sequentially.

### 1a. Native tool (preferred)

If the harness offers a worktree tool (`EnterWorktree`, `WorktreeCreate`, a `/worktree` command, a `--worktree` flag on agent dispatch), use it. It places the directory, creates the branch, and cleans up; a manual `git worktree add` behind its back creates state it cannot see.

### 1b. Fallback - `git worktree`

Directory, in priority order:

1. A worktree directory declared in the user's instructions.
2. An existing project-local `.worktrees/` (preferred) or `worktrees/`.
3. Default: `.worktrees/` at the repo root.

Safety - the directory must be ignored **before** creating anything in it:

```bash
git check-ignore -q .worktrees || {
  printf '\n.worktrees/\n' >> .gitignore
  git add .gitignore && git commit -m "chore: ignore .worktrees"
}
```

Create, branching from the up-to-date base:

```bash
git fetch origin
git worktree add .worktrees/WO-0007 -b feat/WO-0007-invite-accept origin/main
cd .worktrees/WO-0007
```

Sandbox refuses `git worktree add` (permission error)? Tell the user, work in the current checkout, and run work orders sequentially.

## Step 2 - Project setup inside the worktree

Worktrees share the object database, not `node_modules`, virtualenvs or build output. Install per worktree:

```bash
[ -f package-lock.json ] && npm ci
[ -f pnpm-lock.yaml ]    && pnpm install --frozen-lockfile
[ -f yarn.lock ]         && yarn install --frozen-lockfile
[ -f uv.lock ]           && uv sync
[ -f poetry.lock ]       && poetry install
[ -f requirements.txt ]  && python -m venv .venv && .venv/bin/pip install -r requirements.txt
[ -f go.mod ]            && go mod download
[ -f Cargo.toml ]        && cargo build
```

Copy untracked local config the app needs (e.g. `.env.local`) only if the user agrees; never commit it.

Parallel servers and databases need separate ports and schemas per worktree (e.g. `PORT=3001`, `DATABASE_URL=.../app_wo0007`), or the agents will corrupt each other's state.

## Step 3 - Green baseline

```bash
npm test        # or the repo's command
```

Report: `Worktree ready at <path> on <branch>; baseline: <N> tests, 0 failures.` Failing baseline -> report the failures and ask whether to proceed.

## Parallel dispatch rules (for the PM)

- One worktree, one branch, one work order per implementer.
- Work orders running in parallel must have disjoint file sets (check the `Files` lists in the work orders). Overlap -> sequence them (`orchestrating-agents`).
- Shared contracts are frozen before parallel dispatch (`api-design`); a contract change mid-flight stops both sides.
- Integrate one branch at a time onto the base, re-running the suite after each merge.

## Cleanup rules

- Remove only worktrees you created (under `.worktrees/` or `worktrees/`). Anything else belongs to the harness or the user.
- From outside the worktree: `git worktree remove <path>`, then `git worktree prune`.
- Removal refused ("contains modified or untracked files")? Those files exist nowhere else. Show them (`git -C <path> status --porcelain -uall`) and ask: commit, move, or delete. Never `--force` on your own.
- A worktree with an open PR stays until the PR lands - review fixes happen there.

## Quick reference

| Situation | Action |
|---|---|
| Already in a linked worktree | Do not nest; set up and baseline |
| Submodule | Treat as a normal checkout |
| Native tool available | Use it |
| `.worktrees/` exists | Use it (verify ignored) |
| Neither exists | Instructions, else `.worktrees/` |
| Not ignored | Add to `.gitignore`, commit, then create |
| Permission error | Work in place, sequentially; tell the user |
| Baseline red | Report and ask |

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Obviously not in a worktree, skip detection" | Harness worktrees and submodules fool eyeballing. Run step 0. |
| "Any directory name works" | Instructions beat existing dirs beat the default; unignored dirs get committed. |
| "Fresh workspace, baseline can wait" | A dirty baseline makes every later failure ambiguous. |
| "Both agents only touch a little of the same file" | Merge conflicts in parallel agent work cost more than sequencing. |

Adapted from obra/superpowers using-git-worktrees (MIT).
