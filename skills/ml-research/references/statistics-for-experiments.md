# Statistics for ML Experiments

How to compare runs honestly with few seeds. Snippets tested 2026-12-04 (numpy 2.5.5, scipy 1.18.1; rliable 1.2.0 in a separate venv with pandas 2.3.3).

## 1. What to report

| Report | Not |
|---|---|
| mean or IQM, 95% CI, n seeds, what the interval is | a single number |
| all seeds as points or thin lines + aggregate | best seed |
| effect size (difference, with its CI) | only a p-value |
| the decided metric at the decided step | whatever curve point looks best |

Std vs stderr vs CI: std = spread of runs; stderr = std / sqrt(n); 95% t-CI = mean +/- t_{0.975, n-1} * stderr. With n = 3, t = 4.30, so the CI is wide - that is the honest state of knowledge.

## 2. Small-n intervals

```python
import numpy as np
from scipy import stats

def mean_ci_t(x, conf=0.95):
    x = np.asarray(x, float); n = len(x); m = x.mean()
    half = stats.t.ppf((1 + conf) / 2, n - 1) * x.std(ddof=1) / np.sqrt(n)
    return m, m - half, m + half

def bootstrap_ci(x, stat=np.mean, conf=0.95, reps=10_000, seed=0):
    rng = np.random.default_rng(seed); x = np.asarray(x, float)
    boots = stat(rng.choice(x, size=(reps, len(x)), replace=True), axis=1)
    lo, hi = np.quantile(boots, [(1 - conf) / 2, (1 + conf) / 2])
    return stat(x), lo, hi

a = [0.71, 0.74, 0.69, 0.75, 0.72]; b = [0.70, 0.73, 0.66, 0.71, 0.69]
mean_ci_t(a)                       # tested: (0.722, 0.6924, 0.7516)
bootstrap_ci(a)                    # tested: (0.722, 0.704, 0.740) - percentile bootstrap is too narrow at n=5
stats.ttest_ind(a, b, equal_var=False)   # Welch: t=1.52, p=0.166 -> not distinguishable at n=5
```

Rules of thumb:
- Percentile bootstrap undercovers at very small n (< ~10); prefer the t-interval there, or more seeds.
- Use Welch's t-test (unequal variances) for two independent groups; paired tests when runs share seeds/data splits (`stats.ttest_rel`) - pairing often removes a lot of variance.
- Non-normal, small n: Mann-Whitney U (`stats.mannwhitneyu`) - tests distribution shift, not mean.

## 3. How many seeds?

Run a pilot of 5 seeds, estimate std s, then for a target detectable difference d (two-sided, alpha 0.05, power 0.8) use roughly `n per group = 16 * s^2 / d^2` (normal approximation). Example: s = 0.02, d = 0.02 -> 16 seeds per method. If that is unaffordable, state the smallest difference your budget can detect.

```python
from scipy import stats
def n_per_group(s, d, alpha=0.05, power=0.8):
    z = stats.norm.ppf(1 - alpha / 2) + stats.norm.ppf(power)
    return int(np.ceil(2 * (z * s / d) ** 2))      # n_per_group(0.02, 0.02) -> 16
```

## 4. Deep RL: Agarwal et al. 2021

"Deep Reinforcement Learning at the Edge of the Statistical Precipice" (Agarwal, Schwarzer, Castro, Courville, Bellemare; arXiv 2108.13264; NeurIPS 2021 Outstanding Paper). Library: `rliable`. Recommendations:

- **Interval estimates** of aggregate performance via **stratified bootstrap** (resample runs within each task).
- **Performance profiles**: fraction of runs above each normalized-score threshold (score distributions), instead of tables of per-task means.
- **IQM (interquartile mean)**: mean of the middle 50% of all runs x tasks scores. More robust than mean (outliers) and much more statistically efficient than median (median's CI stays wide even with 50 runs, per the paper).
- **Optimality gap** and **probability of improvement** P(X > Y).

numpy-only IQM and stratified bootstrap (matches rliable within bootstrap noise):

```python
import numpy as np
from scipy import stats

def iqm(scores):                              # (num_runs, num_tasks)
    return float(stats.trim_mean(scores.reshape(-1), proportiontocut=0.25))

def stratified_bootstrap_ci(scores, stat=iqm, reps=2000, conf=0.95, seed=0):
    rng = np.random.default_rng(seed); n_runs, n_tasks = scores.shape
    boots = np.empty(reps)
    for i in range(reps):
        idx = rng.integers(0, n_runs, size=(n_runs, n_tasks))
        boots[i] = stat(np.take_along_axis(scores, idx, axis=0))
    lo, hi = np.quantile(boots, [(1 - conf) / 2, (1 + conf) / 2])
    return stat(scores), float(lo), float(hi)
```

rliable (install in its own venv: `pip install rliable "pandas<3"`; rliable 1.2.0 requires `arch<8`, and arch 7.2 fails to import under pandas 3.x):

```python
import numpy as np
from rliable import library as rly, metrics

rng = np.random.default_rng(0)
scores = {"A": rng.normal(1.0, 0.3, size=(10, 5)), "B": rng.normal(0.8, 0.3, size=(10, 5))}  # (runs, tasks), normalized
aggregate = lambda x: np.array([metrics.aggregate_iqm(x), metrics.aggregate_median(x),
                                metrics.aggregate_mean(x), metrics.aggregate_optimality_gap(x)])
point, cis = rly.get_interval_estimates(scores, aggregate, reps=2000)
# tested: A IQM 1.025 CI [0.941, 1.116]; B IQM 0.799 CI [0.703, 0.897]  (numpy version: [0.946, 1.112], [0.705, 0.891])
p, pci = rly.get_interval_estimates({"A,B": (scores["A"], scores["B"])},
                                    metrics.probability_of_improvement, reps=500)
# tested: P(A > B) = 0.704, CI [0.604, 0.806]
```

Normalize scores per task first (e.g. Atari human-normalized: `(score - random) / (human - random)`), so tasks are comparable.

## 5. Many comparisons

Comparing k configs against a baseline on m tasks is k x m tests. Control with Holm-Bonferroni (`statsmodels.stats.multitest.multipletests(p, method="holm")`) or report CIs and treat it as exploratory. Hyperparameter sweeps are selection: re-run the chosen config with fresh seeds before claiming its number.

## 6. Plotting

- Curves: mean or IQM line + CI band over seeds; x axis in env steps (or samples/FLOPs), labelled.
- Final performance: dot + CI per method; individual seeds as faint points.
- Vega-Lite for `show_artifact`: `line` + `errorband` (extent `ci`) layered - spec template in the `data-analysis` skill.
