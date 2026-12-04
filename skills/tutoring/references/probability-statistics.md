# Domain map: probability and statistics

Part of the `tutoring` skill. Prerequisite graph, core concepts, pitfalls, practice types, verified worked examples and resources. Pair with `math-reasoning` for every derivation and `explaining-visually` for distributions (Vega-Lite charts make shape and spread visible).

## Prerequisite graph

```mermaid
graph TD
  SET[Sets, counting: permutations, combinations] --> AX[Probability axioms, sample spaces]
  AX --> COND[Conditional probability, independence]
  COND --> BAYES[Bayes' rule, law of total probability]
  AX --> RV[Random variables, PMF/PDF/CDF]
  CALC[Calculus: sums, integrals] --> RV
  RV --> EXP[Expectation, variance, linearity]
  EXP --> DIST[Named distributions: Bernoulli, binomial, geometric, Poisson, uniform, exponential, normal]
  RV --> JOINT[Joint, marginal, conditional distributions; covariance]
  EXP --> LLN[Law of large numbers]
  JOINT --> CLT[Central limit theorem]
  LLN --> CLT
  CLT --> SAMP[Sampling distributions, standard error]
  SAMP --> EST[Estimation: MLE, method of moments, bias/variance]
  SAMP --> CI[Confidence intervals]
  CI --> HT[Hypothesis tests, p-values, power]
  EST --> REG[Linear regression]
  HT --> REG
  BAYES --> BINF[Bayesian inference: prior, likelihood, posterior]
  EST --> BINF
```

Probe first: conditional probability (most failures trace to it) and expectation/variance rules.

## Core concepts and the one-sentence version

| Concept | One sentence |
|---|---|
| P(A given B) | Restrict the world to B, then ask how much of it is A: P(A and B) / P(B). |
| Independence | Knowing B happened does not change the probability of A: P(A given B) = P(A). |
| Bayes' rule | Posterior is proportional to likelihood x prior; the base rate matters. |
| Random variable | A function from outcomes to numbers. |
| Expectation | Probability-weighted average; linear always, even without independence. |
| Variance | Expected squared distance from the mean; Var(X + Y) = Var X + Var Y only when Cov(X, Y) = 0. |
| LLN | Sample averages settle near the true mean as n grows. |
| CLT | The sum (or mean) of many independent, finite-variance variables is approximately normal, whatever their own shape. |
| Standard error | The standard deviation of an estimator across repeated samples; for a mean, sigma / sqrt(n). |
| Confidence interval | A procedure that captures the true parameter in 95% of repeated samples; not "95% probability the parameter is in this interval" (that is a Bayesian credible interval). |
| p-value | Probability, assuming the null hypothesis and the model are true, of data at least as extreme as observed. Not the probability the null is true. |
| MLE | The parameter value that makes the observed data most probable. |

## Classic pitfalls

| Pitfall | Contrast case |
|---|---|
| Confusing P(A given B) with P(B given A) (prosecutor's fallacy) | Medical test example below: P(+ given disease) = 0.90 but P(disease given +) is about 0.09. |
| Independent vs mutually exclusive | Mutually exclusive events with positive probability are *dependent*: if one happens, the other cannot. |
| Base-rate neglect | Rare condition + imperfect test = most positives are false. |
| Gambler's fallacy | Independent trials have no memory; the geometric distribution is memoryless. |
| Monty Hall "it's 50/50" | The host's choice carries information; simulate it (below). |
| Var(X - Y) = Var X - Var Y | It is Var X + Var Y - 2 Cov(X, Y). Variances never subtract for independent variables. |
| Using the CLT for n = 5 from a heavily skewed distribution | The approximation depends on shape and n; check by simulation. |
| p-value as P(null is true), or p > 0.05 as "no effect" | See the ASA statement (Wasserstein and Lazar 2016). Report effect sizes and intervals. |
| Correlation as causation | Confounders; Simpson's paradox (aggregated trend reverses within groups). |
| Population vs sample standard deviation | Sample uses n - 1 (Bessel's correction) for an unbiased variance estimate. |
| Multiple comparisons | 20 independent tests at 0.05 give about a 64% chance of at least one false positive (1 - 0.95^20). |

## Practice problem types

1. Counting: arrangements, committees, with/without replacement, inclusion-exclusion.
2. Conditional probability from tables and tree diagrams.
3. Bayes with a base rate (tests, spam filters, defect detection).
4. Expectation and variance via linearity and indicator variables.
5. Identify the distribution from a story, then compute.
6. Joint distributions: marginals, conditionals, covariance, independence check.
7. CLT approximations with a continuity correction where appropriate.
8. Confidence intervals and tests (z, t, proportion, two-sample), stating assumptions.
9. Interpret outputs: a regression table, a p-value, a CI, in plain words.
10. Simulation: check an analytic answer by Monte Carlo.

## Worked examples (verified)

**Bayes with a base rate.** Prevalence 1%, sensitivity 90%, false positive rate 9%. P(disease given positive) = 0.9 x 0.01 / (0.9 x 0.01 + 0.09 x 0.99) = 0.009 / 0.0981, about 0.092. Teach with natural frequencies first: of 10,000 people, 100 are sick, 90 test positive; of 9,900 healthy, 891 test positive; 90 / 981 is about 9%.

**Birthday problem.** With 23 people, P(at least one shared birthday) = 1 - (365 x 364 x ... x 343) / 365^23, about 0.507.

**Binomial tail.** n = 10 fair coin flips, P(X >= 8) = (C(10,8) + C(10,9) + C(10,10)) / 1024 = 56 / 1024 = 0.0547.

**t interval.** Sample 12.1, 11.8, 12.4, 12.0, 11.6, 12.3, 12.2, 11.9: mean 12.0375, s about 0.267, t(0.975, 7) about 2.365, 95% CI about (11.81, 12.26).

Check all four (and Monty Hall) before presenting variants:

```python
from math import comb, prod
import numpy as np
from scipy import stats

post = 0.9 * 0.01 / (0.9 * 0.01 + 0.09 * 0.99)
assert abs(post - 0.0917) < 1e-3

p23 = 1 - prod((365 - k) / 365 for k in range(23))
assert abs(p23 - 0.5073) < 1e-4

assert sum(comb(10, k) for k in range(8, 11)) / 2**10 == 0.0546875
assert abs((1 - stats.binom.cdf(7, 10, 0.5)) - 0.0546875) < 1e-12

x = np.array([12.1, 11.8, 12.4, 12.0, 11.6, 12.3, 12.2, 11.9])
m, s, n = x.mean(), x.std(ddof=1), len(x)
half = stats.t.ppf(0.975, n - 1) * s / np.sqrt(n)
assert abs(m - half - 11.814) < 1e-3 and abs(m + half - 12.261) < 1e-3

rng = np.random.default_rng(0)  # Monte Carlo checks: birthday and Monty Hall
days = rng.integers(0, 365, size=(20_000, 23))
mc = np.mean([len(set(row)) < 23 for row in days])
car, pick = rng.integers(0, 3, 100_000), rng.integers(0, 3, 100_000)
switch_wins = np.mean(car != pick)  # switching wins exactly when the first pick was wrong
assert abs(mc - p23) < 0.02 and abs(switch_wins - 2 / 3) < 0.01
print(f"Bayes {post:.4f}, birthday {p23:.4f} (MC {mc:.3f}), Monty Hall switch {switch_wins:.3f}, CI ({m-half:.3f}, {m+half:.3f})")
```

## Visuals that teach (via `explaining-visually`)

- Tree diagram or 2x2 natural-frequency table for every Bayes problem.
- Histogram of sample means for n = 1, 5, 30 from a skewed distribution: CLT you can see.
- 100 simulated confidence intervals, colored by whether they cover the true mean: the frequentist meaning of 95%.
- Scatter plot with a group-colored overlay for Simpson's paradox.

## Resources

- Blitzstein and Hwang, *Introduction to Probability* (2nd ed., CRC, 2019); free PDF and Stat 110 lectures from the authors.
- OpenIntro Statistics (free, openintro.org).
- Wasserman, *All of Statistics* (Springer, 2004): fast, mathematical; for ML-bound learners.
- Seeing Theory (Brown University): interactive visual introductions.
- Wasserstein, R. L., and Lazar, N. A. (2016). The ASA statement on p-values: context, process, and purpose. *The American Statistician*, 70(2), 129-133.
