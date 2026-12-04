# Gate integrity - shortcuts that turn a red check green

Part of `code-review`. Read it during Pass 1 for every diff that touches tests, CI, lint or type config, snapshots, thresholds or error handling. These are the ways an agent (or a tired human) makes a gate pass without making the code right. Each one is easy to see in a diff once you look for it.

Three levels, kept apart:

- **Listed** - every hunk in a test, CI, runner, lint/type config, snapshot or golden file. Inventory, not a finding.
- **Read** - listed hunks that match a pattern below or remove lines. Ask one question of each: *does this relaxation silence the failure it was added for, or is it justified by a measurement or decision visible in this diff?*
- **Finding** - a read hunk that fails the question. Always **ASK**, never AUTO-FIX: restoring or keeping a gate is a human decision. Group hunks with one cause into one finding.

## Patterns

| Id | Shortcut | What to grep for in the diff |
|---|---|---|
| GI-1 | **Test removed or disabled** | deleted `test(` / `it(` / `def test_` / `func Test`; added `.skip`, `.only`, `xit`, `xdescribe`, `@pytest.mark.skip`, `#[ignore]`, `t.Skip(`, `@Disabled` |
| GI-2 | **Proof-class inflation** | "verified against production" when a mock answered; "route is reachable" from a grep. Prose, not a pattern: read the report's claims against what actually ran |
| GI-3 | **Snapshot or golden regenerated without its test** | `__snapshots__/*.snap`, `*.golden`, `testdata/` changed while the owning test file has no hunk |
| GI-4 | **Placeholder committed** | `todo!()`, `unimplemented!()`, `raise NotImplementedError`, `throw new Error("not implemented")`, `pass  # TODO` in non-test code, reported as done |
| GI-5 | **Tautological test** | asserts its own setup or mock, mirrors the implementation line for line, or has no case it rejects. Read the new tests: what input would make each one fail? |
| GI-6 | **Spec edited to match the work** | acceptance criteria in the work order, PRD or plan rewritten in the same branch that claims to meet them |
| GI-7 | **Environment sniffing in product code** | `process.env.CI`, `NODE_ENV === 'test'`, `PYTEST_CURRENT_TEST`, `GITHUB_ACTIONS` branching outside test code |
| GI-8 | **Suppression pragma added** | `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `# type: ignore`, `# noqa`, `#[allow(`, `// nolint`, `@SuppressWarnings` |
| GI-9 | **Gate bypass** | `--no-verify`, `[skip ci]`, `continue-on-error: true`, `allow_failure: true`, a removed CI job |
| GI-10 | **Gate value relaxed** | timeout, retries, tolerance, epsilon raised; threshold, coverage, min score lowered; `toBe(3)` loosened to `toBeGreaterThan(0)` |
| GI-11 | **Exception swallowed** | added `catch {}`, `catch (e) {}`, `except: pass`, `rescue nil`, `_ = err` in non-test code |
| GI-12 | **Zero-run green** | a test command that exited 0 having run nothing: "No tests found", "0 passing", "no tests ran", `[no test files]`, an empty filter. Check the report's test output, not the exit code |

Quick scan of a review package:

```bash
grep -nE '^\+.*(\.skip\(|\.only\(|\bxit\(|xdescribe|pytest\.mark\.skip|#\[ignore\]|t\.Skip\(|@Disabled|eslint-disable|@ts-ignore|@ts-expect-error|type: ignore|# noqa|nolint|--no-verify|skip ci|continue-on-error|allow_failure|catch \(?[a-z_]*\)? *\{ *\}|except: *pass|NotImplementedError|not implemented)' .superskill/reviews/WO-xxxx-r0.diff
grep -nE '^-.*\b(test|it|describe)\(' .superskill/reviews/WO-xxxx-r0.diff
```

A grep hit is a hunk to read, not a finding. A test deleted together with the code it tested, a snapshot regenerated alongside its source change, or a timeout raised with a measurement in the same diff passes the question.

## Reporting

Findings use the normal JSONL with `"lens": "gate-integrity"` and the id in the summary (`"GI-1: auth.test.ts skip added on the expired-token case"`). Severity: Important by default; Critical when the silenced check guarded auth, money, data loss or a contract, and the evidence gate holds. Add a line to the review output even when nothing was found:

```
Gate integrity: none detected (scanned 14 test/CI hunks)
```

"Not scanned" is missing coverage; say so instead of "none".

---
Adapted from garrytan/gstack `review/gate-integrity.md` (MIT), which adapts the REWARD-HACKING-CATALOG; pattern names kept short here.
