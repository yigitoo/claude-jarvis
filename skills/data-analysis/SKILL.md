---
name: data-analysis
description: Use when the user shares a CSV, Parquet, JSON, spreadsheet export or database table and asks "what does this data say", "analyze this", "find insights", "why did X drop", "is this difference significant", "compare groups", "A/B test results", wants EDA, a chart or dashboard from data, or wants to analyze experiment logs or metrics - including results produced by ml-research runs.
---

# Data Analysis

## Overview

Analysis exists to answer a question with data, honestly. Most wrong conclusions come not from bad math but from skipped steps: an unclear question, an unaudited dataset, a chart that misleads, or a "significant" result found by testing twenty things.

**Core principle:** Question first, audit before analysis, estimate effects with uncertainty, and communicate the answer - not the process.

## When to Use

- A data file or table plus a question (or "find something interesting")
- Comparing groups, A/B test readouts, before/after changes, segment breakdowns
- Building a chart or a small dashboard from data
- Analyzing training logs / experiment results (JSONL from `ml-research`)
- Sanity-checking someone else's numbers

**When NOT to use:**
- Training a model and claiming its accuracy -> `ml-research` (it uses this skill for the analysis part)
- Defining product metrics and dashboards for a product -> `product-metrics`
- Gathering facts from the web -> `deep-research`
- Pure probability/statistics theory questions -> `math-reasoning` / `tutoring`

## The Iron Law

```
NO CONCLUSION WITHOUT: THE QUESTION WRITTEN DOWN, THE DATA AUDITED, AND AN EFFECT SIZE WITH ITS UNCERTAINTY
```

"B converts better" is not a result. "B converts 1.3 points higher (95% CI -0.4 to +3.1; p = 0.13; n = 5,000) - not distinguishable from no effect at this sample size" is.

## The Process

Create a todo per step.

### Step 1 - Question first

Write before opening the data:
- **Question:** "Did the new onboarding (variant B) increase 7-day conversion vs A?"
- **Decision it feeds:** "Roll out B to everyone or not."
- **Metric definition:** numerator, denominator, unit of analysis (user / session / order), time window.
- **What result would change the decision:** "a lift >= 1 point".
- If the user said "find insights": propose 2-4 concrete questions based on the columns, pick with them (or state your pick), then proceed. Label anything found by open-ended exploration as **exploratory** (hypothesis-generating, needs confirmation).

### Step 2 - Data audit

Run the bundled audit, then read its warnings one by one:

```bash
python scripts/data_audit.py data.csv --target converted --id user_id --time signup_date
```

It reports types, missing %, uniques, min/median/max, IQR outliers, top values, duplicates, id-like columns, numeric-as-text, sentinel codes (-1, 999, ...), target imbalance, and leakage suspects (|corr| with target > 0.95). Tested on a synthetic dataset with planted problems; it flagged all of them (duplicates, 999 sentinels, text-encoded numbers, a leaked post-outcome column).

Then by hand:
- [ ] **Grain:** what is one row? Is the id unique at that grain?
- [ ] **Types:** dates parsed, numbers numeric, categories consistent ("TR" vs "tr" vs "Turkey")
- [ ] **Missing:** how much, where, and is it informative (missing revenue = no purchase, or = logging bug?)
- [ ] **Outliers:** real (whales) vs errors (sentinels, unit mix-ups, test accounts) - decide and document, never silently drop
- [ ] **Coverage:** time range, gaps, sudden level shifts (logging changes), all groups present
- [ ] **Leakage:** columns that are only known after the outcome (refunds, "cancel_reason", post-period aggregates); for prediction, split by time/group
- [ ] **Sample ratio mismatch** (A/B tests): is the split close to the designed ratio? A chi-square on counts with p < 0.001 means the assignment is broken - stop.
- [ ] **Reconcile a total** with a known number (dashboard, finance). If it does not match, find out why before going on.

Write the cleaning decisions in a list (they go in the report's method section).

### Step 3 - Explore (EDA)

Univariate first (distribution of each relevant column: histogram/ECDF for numbers, counts for categories), then the relationship you care about, then segments. Look at raw rows behind every surprising number. Keep a log of what you looked at - it is the denominator for multiple comparisons later.

Tool choice:

| Data size / shape | Use |
|---|---|
| < ~1 GB, interactive | pandas |
| bigger, many columns, speed | polars (lazy `scan_parquet`) |
| files on disk, SQL-shaped questions, larger than RAM | DuckDB SQL over CSV/Parquet directly |

Tested snippets for all three are in `references/pandas-polars-duckdb.md` (pandas 3.1, polars 2.2, duckdb 2.0). Note: in DuckDB 2.x, relations have no `.fetchone()`; use `.fetchall()`, `.df()` or `.pl()`.

### Step 4 - Estimate the effect, with uncertainty

Choose by question and data type (details, code and outputs in `references/statistics.md`):

| Question | Estimate | Test / interval |
|---|---|---|
| Difference in two proportions (conversion) | difference in rates | Newcomb CI for the difference, z-test |
| Difference in means, roughly symmetric | mean difference, Cohen's d | Welch t-test (not Student's) |
| Skewed metric (revenue, latency) | median difference or trimmed mean; rank-biserial r | bootstrap CI; Mann-Whitney U (tests distribution shift) |
| Two categorical variables | Cramer's V | chi-square test of independence |
| Two numeric variables | Pearson r (linear) / Spearman rho (monotonic) | Fisher-z CI |
| Many segments / metrics | per-segment estimates | Holm (familywise) or Benjamini-Hochberg (FDR) correction |
| "How many users do I need?" | minimum detectable effect | power analysis before the test |

Rules:
- **Effect size + CI first, p-value second.** A tiny p with a negligible effect is not interesting; a large effect with a wide CI says "need more data".
- **Decide the test before looking.** Switching tests until one is significant is p-hacking.
- **Correct for multiple comparisons** when you tested several segments/metrics. Example from the tested run: US segment p = 0.029 uncorrected became 0.117 after Holm - not a finding.
- **Correlation is not causation.** Only randomized assignment supports causal language. For observational data, say "associated with", name plausible confounders, and check whether the relationship holds within segments (Simpson's paradox).
- **Unit of analysis = unit of randomization.** Randomized by user but analyzing sessions inflates n and shrinks CIs falsely.

### Step 5 - Visualize honestly

Pick the chart by the comparison (Vega-Lite templates, validated against the v5 schema and rendered, in `references/vega-lite-charts.md`):

| Message | Chart |
|---|---|
| Compare a few group estimates | dot or bar + CI error bars (bars start at 0) |
| Trend over time | line; band for uncertainty across seeds/samples |
| Distribution | histogram or ECDF; box/violin to compare many groups |
| Relationship | scatter (log scale for skewed), with transparency for overplotting |
| Part of whole | stacked bar; avoid pie beyond 3 slices |

Every chart: a title that states the finding ("B converts 1.3 pts higher; CI includes 0"), labeled axes with units, the n, and a defined interval. No dual y-axes, no truncated bar axes, no 3D. In Jarvis show it via `show_artifact` with `kind: "chart"` and the Vega-Lite spec (data inlined - remote data URLs are not allowed). For chart color and styling decisions, use the `dataviz` guidance if available.

### Step 6 - Communicate

Structure (answer first):
1. **Answer** in one or two sentences with the effect, CI and what it means for the decision.
2. **Evidence:** the key chart and/or table.
3. **Caveats:** data issues, exploratory vs confirmatory, causal limits.
4. **Recommendation / next step.**
5. **Method** (short): data source + version/hash, cleaning decisions, tests used.

Numbers: round to the precision that matters (conversion 11.4%, not 0.113765); give absolute and relative changes ("+1.3 points, +13% relative"); always the n.

### Step 7 - Make it reproducible

- Raw data read-only; cleaning in code, never by hand in a spreadsheet.
- One script or notebook that runs top to bottom (marimo or Jupyter conventions in `rapid-prototyping`); restart-and-run-all before sharing.
- Record data file SHA-256 (helper in `ml-research`), library versions, random seeds for bootstraps.
- Save derived tables (`data/derived/*.parquet`) with the code that made them.

## Analysis Traps

| Trap | What happens | Guard |
|---|---|---|
| Simpson's paradox | aggregate trend reverses within every segment (mix shift between groups) | compare within segments; check group composition over time |
| Survivorship bias | analyzing only users/items that remained (churned users missing from "active users" data) | ask what rows are absent and why |
| Regression to the mean | extreme groups picked by a noisy metric look "improved" next period without any intervention | use a control group; do not select on the outcome |
| Base-rate neglect | "90% of churners did X" when 90% of everyone did X | compare rates against the base population |
| Peeking | checking an A/B test daily and stopping when p < 0.05 inflates false positives | fix n in advance (power analysis) or use sequential methods built for peeking |
| Wrong denominator | conversion per session vs per user; averages of averages | define numerator/denominator in step 1; weight correctly |
| Selection on post-treatment variables | filtering "users who saw the new page" in only one arm | analyze by assignment (intention to treat) |
| Time-zone / boundary effects | daily metrics shifted by UTC vs local midnight; partial last day | state the time zone; drop incomplete periods |

## Worked Example

User: "Here's our A/B export (events.parquet). Did variant B work?"

Bad:
> B's conversion is 11.4% vs A's 10.0% - a 13% improvement! B wins. US users especially love B (p = 0.03).

(No audit - the file has duplicates and a leaked column; no CI; "13%" relative without absolute; US result is one of four segment tests, not corrected; causal language for a segment that was not the pre-registered question.)

Good:
> **Answer:** B's 7-day conversion is 11.4% vs 10.0% for A: +1.3 points (95% CI -0.4 to +3.1, z-test p = 0.13, n = 5,000 users after removing 12 duplicate rows). The data are consistent with no effect and with a lift of up to ~3 points. The test was sized too small: detecting 10% -> 12% with 80% power needs ~3,800 users per arm; we have ~2,500.
> **Segments (exploratory):** no country shows a significant lift after Holm correction (smallest adjusted p = 0.12).
> **Data notes:** dropped 12 exact duplicates; `sessions` has 30 values of 999 (treated as missing); `refund_issued` is a post-outcome column (excluded).
> **Recommendation:** keep the test running to ~3,800 users/arm, then re-read with the same pre-declared metric.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "The data looks clean" | You have not audited it. Run the audit; it takes a minute. |
| "The difference is obvious from the chart" | Charts of small samples look convincing. Compute the CI. |
| "p < 0.05 in this segment, that's a finding" | One of many tests. Correct for multiplicity or call it exploratory. |
| "I'll drop the outliers to get cleaner results" | Outliers may be the business (whales) or a bug. Investigate, decide, document, show both. |
| "Correlation this strong must be causal" | Confounders, reverse causation, selection. Only randomization licenses causal claims. |
| "Relative lift sounds better" | Report absolute and relative. "+50%" from 0.2% to 0.3% misleads. |
| "I'll clean this column in Excel quickly" | Then nobody can reproduce it. Clean in code. |

## Red Flags - STOP

- You cannot say what one row represents
- A total does not reconcile with a known number and you are continuing anyway
- A/B split is far from the designed ratio (sample ratio mismatch)
- You ran several tests and are reporting the significant one
- A feature correlates almost perfectly with the target
- Chart without units, n, or interval definition; bar axis not starting at zero
- Causal words ("drives", "causes", "because of") from observational data
- Results from a notebook you have not re-run top to bottom

## Quick Reference

| Step | Tool / output |
|---|---|
| Question | question + decision + metric definition + threshold |
| Audit | `python scripts/data_audit.py <file> --target --id --time` |
| Wrangle | pandas / polars / DuckDB (`references/pandas-polars-duckdb.md`) |
| Estimate | effect + 95% CI (`references/statistics.md`) |
| Multiple tests | Holm / BH via `statsmodels.stats.multitest.multipletests` |
| Chart | Vega-Lite v5 via `show_artifact` (`references/vega-lite-charts.md`) |
| Report | answer, evidence, caveats, recommendation, method |

## Integration

- **Before:** `product-metrics` (metric definitions), `rapid-prototyping` (notebook conventions), `deep-research` (external benchmarks for context).
- **After:** `writing-prds` / `prioritizing-work` (decisions based on the findings), `explaining-visually` (teaching charts), `growth-experiments` (designing the next A/B test with a power analysis).
- **With:** `ml-research` (analyzing runs, seeds, CIs), `math-reasoning` (derivations of tests), `tutoring` (learning statistics step by step).
- **Jarvis:** charts via `show_artifact` kind `chart`, tables via kind `table` (`{columns, rows}`), the written answer via kind `markdown`; save the conclusion and data hash with `brain_put` (slug `analyses/<date>-<topic>`).
- **Bundled:** `scripts/data_audit.py`, `references/pandas-polars-duckdb.md`, `references/statistics.md`, `references/vega-lite-charts.md`.

---
Skill format (Iron Law, rationalizations, red flags) follows obra/superpowers conventions (MIT).
