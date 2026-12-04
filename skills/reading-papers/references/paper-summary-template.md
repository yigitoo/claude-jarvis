# Paper Summary Template

Copy, fill every section, delete guidance lines. Every claim/evidence line carries a pointer (Sec/Eq/Tab/Fig). Short papers or pass-1 reads: fill sections 1-4 and mark the rest "not read".

---

# <Short name>: <Full title>

**Citation:** <Authors (first + "et al." if > 3)>, <year>. arXiv:<id>v<N> / <venue + year or "preprint">.
**Links:** abs <url> | pdf <url> | code <url or "none found"> | reviews <OpenReview url or "n/a">
**Read:** pass <1|2|3> on <date>; version <vN>. Reader confidence: <low|medium|high>.

## 1. TL;DR (3 sentences)

<What problem. What they do. What they show, with the main number and its uncertainty.>

## 2. Five Cs

| C | Answer |
|---|---|
| Category | <method / benchmark / analysis / theory / system / survey> |
| Context | <2-4 key prior works or theory it builds on> |
| Correctness | <do the assumptions look valid at a glance?> |
| Contributions | <bullet list as the authors state them> |
| Clarity | <well written? where is it hard?> |

## 3. Problem and setting

- Task / setting: <inputs, outputs, environment, data>
- Assumptions: <stated> | <unstated, found by you>
- Why prior work falls short (authors' account): <...>

## 4. Method

- Core idea in one sentence: <...>
- Mechanism: <how it works, 3-8 lines>
- Algorithm sketch / pseudocode with equation pointers:

```
1. ... (Eq. 3)
2. ... (Eq. 5)
```

### Notation

| Symbol | Type/shape | Meaning | Defined at |
|---|---|---|---|
| | | | |

### Key equations

For each: (Eq. N) -> in words -> role of each term -> sanity check (limits, shapes, sign).

## 5. Claims vs evidence

| # | Claim (falsifiable) | Evidence (pointer, n seeds, interval type) | Verdict | Why |
|---|---|---|---|---|
| 1 | | | Supported / Partially / Not supported / Not tested | |

Audit notes:
- Baselines: <strongest? tuned equally? re-run?>
- Ablations: <which components isolated?>
- Variance: <seeds, error bar definition>
- Compute: <reported? parity with baselines?>
- Leakage: <splits, tuning data, contamination>
- Cherry-picking: <benchmark subset? selected examples?>

## 6. Limitations

- Stated by authors: <...>
- Found by reader: <...>

## 7. Related-work map

| Relation | Papers (fetched, with year + id) |
|---|---|
| Builds on | |
| Competes with | |
| Followed by (notable citing work) | |
| Read first (background) | |

## 8. Reproduce plan (if relevant)

- Target result: <number/curve + pointer>
- Smallest setting: <env/dataset, estimated compute>
- Spec gaps and how filled: <gap -> source>
- Baseline to reproduce first: <...>
- Success criterion and seeds: <...>
- Hand-off: `ml-research` / `rapid-prototyping`

## 9. So what (for this user)

- Should they use / build on it? <yes/no/conditions>
- Open questions / follow-up ideas: <...>
- Check-your-understanding questions (teaching mode): <2-3>
