# Statistics for Data Analysis

Estimates, intervals, tests and corrections with tested code. Ran 2026-12-04 with scipy 1.18.1, statsmodels 0.15.0, numpy 2.5.5 on the synthetic A/B dataset described in `pandas-polars-duckdb.md` (after dropping duplicates: A 2,530 users, B 2,470). Outputs shown are real.

## 0. Choosing

```
What are you comparing?
  two proportions (rates)           -> diff + Newcomb CI, z-test                      (section 1)
  two groups, numeric, ~symmetric   -> mean diff + Welch t, Cohen's d                 (section 2)
  two groups, numeric, skewed       -> median diff bootstrap CI, Mann-Whitney, r_rb   (section 2)
  paired measurements (before/after same units) -> paired t / Wilcoxon signed-rank   (section 2)
  category x category               -> chi-square + Cramer's V                        (section 3)
  numeric x numeric                 -> Pearson r + CI / Spearman rho                  (section 5)
  many tests                        -> Holm or Benjamini-Hochberg                     (section 4)
  planning                          -> power analysis                                 (section 6)
```

Setup used below:

```python
import numpy as np, pandas as pd
from scipy import stats
from statsmodels.stats.proportion import proportions_ztest, confint_proportions_2indep
from statsmodels.stats.multitest import multipletests

df = pd.read_parquet("events.parquet").drop_duplicates()
a, b = df[df.variant == "A"], df[df.variant == "B"]
```

## 1. Two proportions

```python
count = np.array([b.converted.sum(), a.converted.sum()]); nobs = np.array([len(b), len(a)])
z, p = proportions_ztest(count, nobs)
lo, hi = confint_proportions_2indep(count[0], nobs[0], count[1], nobs[1], method="newcomb")
diff = count[0] / nobs[0] - count[1] / nobs[1]
# conv B-A = +0.0134 (95% CI -0.0038 to +0.0306), z=1.53, p=0.126
```

Read it: +1.3 points, CI spans 0 -> not distinguishable from no effect at this n. Not "B loses" and not "B wins".

Sample ratio mismatch check (do this first for any A/B test):

```python
stats.chisquare([len(a), len(b)])          # expected 50/50; p < 0.001 -> assignment broken, stop
```

## 2. Numeric outcomes

```python
ra, rb = a.revenue.dropna().to_numpy(), b.revenue.dropna().to_numpy()

stats.ttest_ind(rb, ra, equal_var=False)    # Welch: t=-0.20, p=0.84
mw = stats.mannwhitneyu(rb, ra, alternative="two-sided")
rank_biserial = 2 * mw.statistic / (len(ra) * len(rb)) - 1     # p=0.209, r=0.021 (effect size, -1..1)

def cohens_d(x, y):
    nx, ny = len(x), len(y)
    sp = np.sqrt(((nx - 1) * x.var(ddof=1) + (ny - 1) * y.var(ddof=1)) / (nx + ny - 2))
    return (x.mean() - y.mean()) / sp
cohens_d(rb, ra)                            # -0.006

res = stats.bootstrap((rb, ra), lambda x, y: np.median(x) - np.median(y), n_resamples=5000,
                      vectorized=False, random_state=0, method="percentile")
res.confidence_interval                     # median diff 95% CI [-0.93, 2.02]
```

Notes:
- Welch, not Student: unequal variances are the norm; Welch loses almost nothing when they are equal.
- Mann-Whitney tests whether one distribution tends to be larger, not whether medians differ. Report it with the rank-biserial r and the median difference CI.
- Revenue-like metrics: the mean is what the business sums, but it is dominated by whales. Report mean (with bootstrap CI) and median; consider winsorizing at p99 as a sensitivity check, documented.
- Paired data: `stats.ttest_rel(after, before)` or `stats.wilcoxon(after - before)`.
- Cohen's d rough labels (0.2 small, 0.5 medium, 0.8 large) are conventions from behavioral science; in product metrics, translate to business units instead.

## 3. Categorical association

```python
ct = pd.crosstab(df.country, df.converted)
chi2, p_chi, dof, expected = stats.chi2_contingency(ct)
cramers_v = np.sqrt(chi2 / (ct.to_numpy().sum() * (min(ct.shape) - 1)))
# chi2=3.81 dof=3 p=0.283 cramers_v=0.028
```

Check `expected`: if many expected counts are < 5, use Fisher's exact test (2x2: `stats.fisher_exact`) or merge sparse categories.

## 4. Multiple comparisons

Testing 4 countries for a B-vs-A lift:

```python
pvals, names = [], []
for c, g in df.groupby("country"):
    cnt = [g[g.variant == "B"].converted.sum(), g[g.variant == "A"].converted.sum()]
    n = [(g.variant == "B").sum(), (g.variant == "A").sum()]
    pvals.append(proportions_ztest(cnt, n)[1]); names.append(c)
_, p_holm, _, _ = multipletests(pvals, alpha=0.05, method="holm")      # familywise error
_, p_bh, _, _ = multipletests(pvals, alpha=0.05, method="fdr_bh")      # false discovery rate
#   country      p  p_holm   p_bh
# 0      DE  0.398   0.718  0.398
# 1      GB  0.052   0.156  0.104
# 2      TR  0.359   0.718  0.398
# 3      US  0.029   0.117  0.104
```

US looked "significant" alone (0.029) and is not after correction. With 4 null tests at alpha 0.05, the chance of at least one false positive is 1 - 0.95^4 = 18.5%.

Holm for a small set of confirmatory claims; BH when screening many (features, segments) and you accept a known fraction of false discoveries. Count every test you looked at, including the ones you did not report.

## 5. Correlation

```python
x, y = df.sessions.replace(999, np.nan), df.revenue
m = x.notna() & y.notna()
r = stats.pearsonr(x[m], y[m])
r.statistic, r.confidence_interval(0.95)    # 0.002, [-0.026, 0.031]
stats.spearmanr(x[m], y[m])                 # rho=-0.012, p=0.41
```

Always scatter-plot before trusting r (Anscombe's quartet). Spearman for monotonic/non-linear or outlier-heavy data. Correlation across groups can reverse within groups (Simpson's paradox) - check by segment.

## 6. Power and sample size (before running a test)

```python
from statsmodels.stats.power import NormalIndPower
from statsmodels.stats.proportion import proportion_effectsize
es = proportion_effectsize(0.12, 0.10)                    # Cohen's h
NormalIndPower().solve_power(es, alpha=0.05, power=0.8)   # -> 3835 users per arm
```

For means: `statsmodels.stats.power.TTestIndPower().solve_power(effect_size=d, alpha=0.05, power=0.8)`. If the needed n is unaffordable, report the minimum detectable effect for the n you have instead of running an underpowered test and reading tea leaves.

## 7. Bootstrap, generally

When no formula fits (ratios, medians, custom metrics): resample the **unit of randomization** (users, not events) with replacement, recompute the statistic, take percentiles. 2,000-10,000 resamples; fix the seed; for small n (< ~20) prefer `method="BCa"` (scipy default) or a t-interval. For clustered data (sessions within users), resample clusters.

## 8. Reporting template

```
<Metric>: <B value> vs <A value> (<absolute diff>, <relative diff>), 95% CI [<lo>, <hi>], <test> p = <p>, n = <nA>/<nB> <units>.
Interpretation: <what the CI says about plausible effect sizes and the decision>.
Caveats: <exploratory? multiple tests? data issues? causal limits?>
```
