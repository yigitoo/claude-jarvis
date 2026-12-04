# Parallel dispatch - lanes and independent problem domains

Part of `orchestrating-agents`. Parallelism saves wall-clock time only when the work is truly independent. When it is not, it creates merge conflicts and contradictory fixes that cost more than it saved.

## When parallel is allowed

All must be true:
- Different files (no overlap in the work orders' Files sections, including generated files, lockfiles and migrations).
- No producer -> consumer edge between them (`board.mjs` lists both as ready).
- No shared mutable resource during the work (the same dev database, the same port, the same fixture directory) - or each gets its own.
- Each can be understood without the other's result.

Typical safe lanes after a contract freeze:
- **BE lane** implements the contract.
- **FE lane** builds against a mock generated from the contract.
- **MKT lane** writes the copy deck and launch assets.

Typical safe ad hoc fan-out: three test files failing for unrelated reasons; three independent bug reports in different subsystems; research questions on separate topics (`deep-research`).

## When not

- Failures that might share a cause - investigate together first (`systematic-debugging`), then split.
- Exploratory work where you do not yet know what is broken.
- Two tasks touching the same file, route table, schema or lockfile - sequence them, or carve the shared piece into its own earlier work order.

## Mechanics

1. One worktree per parallel implementer when they commit: `git worktree add ../wt-wo3 -b feat/wo-0003` (`git-workflow`). Record each worktree path and its BASE in the ledger.
2. Issue all parallel dispatches **in the same message** - one dispatch per message is sequential.
3. Each dispatch is self-contained and focused: one domain, all the context it needs (paths, error output, test names), explicit constraints, explicit return format.
4. Review each result separately with its own package and reviewer.
5. Integrate: merge lane branches into the feature branch one at a time, run the full suite after each merge, then run the integration work order.
6. Spot-check: parallel agents make systematic errors (the same wrong assumption in each lane). Read one diff from each lane yourself before integrating.

## Prompt shape for ad hoc fan-out

```
Fix the 3 failing tests in src/agents/abort.test.ts:
1. "aborts tool with partial output capture" - expects 'interrupted at' in message
2. "handles mixed completed and aborted tools" - fast tool aborted instead of completed
3. "tracks pendingToolCount" - expects 3 results, gets 0

Likely timing issues. Find the root cause - real bug or test race - before changing anything.
Constraints: change only src/agents/abort.ts and its test file. Do not increase timeouts;
replace sleeps with event-based waits if the test is racy. Do not dispatch subagents.
Return: root cause (2-3 lines), files changed, test command and its output.
```

Bad versions: "fix all the tests" (too broad), "fix the race condition" (no location), no constraints (it refactors everything), "fix it" (no return contract).

## Integration checklist

- [ ] Every lane returned a status and its review is clean or parked with rulings
- [ ] No two lanes edited the same file (check `git diff --name-only` per lane)
- [ ] Full suite green after each merge, not only at the end
- [ ] The integration work order swapped mocks for real and ran e2e
- [ ] Ledger has one completion line per lane and an integration line

---
Adapted from obra/superpowers `dispatching-parallel-agents` (MIT).
