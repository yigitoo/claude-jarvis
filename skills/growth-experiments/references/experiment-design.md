# Experiment design

Reference for `growth-experiments`. Covers the experiment document, sample-size math, running and analyzing a two-variant test on a conversion metric, and what to do when traffic is too low. For continuous metrics (revenue per user, time) and complex designs, use the `data-analysis` skill or a statistician-reviewed tool.

## 1. Experiment doc (write before building)

```markdown
# EXP-014: Template picker as first onboarding step

Hypothesis: Because retained users mostly start from templates and new users stall on blank
setup (interviews 3/5; template start 3x more common among retained), we believe opening
onboarding on a template picker for new self-serve signups will increase 7-day activation
from 24% to 32% (+8 pts), measured by `report_generated` within 7 days of `signup_completed`.

Population: new self-serve signups, web, all locales. Excluded: invited users, internal/test accounts.
Randomization unit: account (B2B); assignment at signup; sticky.
Variants: control (current blank project) / treatment (template picker + sample data, invite step deferred).
Primary metric: 7-day activation rate (per account).
Guardrails: day-1 error rate, support tickets per signup, 7-day invite rate (must not drop > 2 pts).
Secondary (learning): time to first report, template chosen.
Sample size: 494 per arm (alpha 0.05 two-sided, power 0.8, baseline 24%, MDE +8 pts) -> `scripts/sample-size.mjs`.
Duration: 4 full weeks from 2026-12-07 (39 signups/day); analysis 7 days after the last enrollment
  (activation window must close).
Decision rule: ship if primary is significant at 0.05 and no guardrail is significantly worse;
  if not significant, keep control and record the CI.
Owner / flag: WO-0031 / `onboarding_template_picker`.
```

## 2. Sample size: the math

Two-sided test of two proportions, equal allocation. Per-arm sample size:

```
n = ( z_(1-alpha/2) * sqrt(2 * pbar * (1 - pbar)) + z_(1-beta) * sqrt(p1(1-p1) + p2(1-p2)) )^2 / (p2 - p1)^2

p1    = baseline rate
p2    = baseline + MDE
pbar  = (p1 + p2) / 2
alpha = false-positive rate (0.05 -> z = 1.960)
power = 1 - beta (0.80 -> z = 0.842; 0.90 -> z = 1.282)
```

Rule of thumb (Lehr): `n per arm ~ 16 * p(1-p) / delta^2` for alpha 0.05 and power 0.8 (use `p` = baseline).

### Worked numbers (from `scripts/sample-size.mjs`)

| Baseline | MDE | n per arm | Total | Note |
|---|---|---|---|---|
| 10% | +10% relative (to 11%) | 14,751 | 29,502 | Classic landing-page test: needs real traffic |
| 5% | +1 pt (to 6%) | 8,158 | 16,316 | |
| 24% | +5 pts (to 29%) | 1,222 | 2,444 | Activation test, small product |
| 24% | +8 pts (to 32%) | 494 | 988 | Bigger change -> 2.5x fewer users |
| 30% | +5% relative, 3 arms | 17,991 | 53,973 | Bonferroni alpha 0.025 per comparison |

Check by hand for row 1 with the rule of thumb: `16 * 0.1 * 0.9 / 0.01^2 = 14,400` - close to 14,751.

### What drives n

- n scales with `1 / delta^2`: halving the MDE quadruples the sample.
- Rates near 50% need the most samples per point of absolute lift; tiny base rates need large relative lifts.
- More arms -> more users and stricter alpha per comparison. Two arms by default.
- Higher power (0.9) costs ~34% more users than 0.8.

### Picking the MDE

The MDE is the smallest effect **worth acting on**, not the effect you hope for. Ask: "If the true lift were X, would we ship it given its cost?" If the business-meaningful MDE needs more traffic than you have in ~4-6 weeks, do not run the A/B test (section 8).

## 3. Randomization and assignment

- Unit = the entity whose behavior the metric measures: user for B2C, account for B2B (users in one workspace influence each other).
- Deterministic hashing: `variant = hash(experiment_key + unit_id) mod 100 < 50 ? "control" : "treatment"`. Sticky across sessions and devices (for logged-in units).
- Assign at the moment the experience diverges; log `experiment_viewed { experiment_key, variant }` at that moment (exposure).
- Analyze **intent-to-treat**: everyone assigned, in the arm they were assigned to, regardless of whether they completed the flow.
- Exclude internal and test accounts before assignment, not after.
- Avoid overlapping experiments on the same surface; if unavoidable, use mutually exclusive layers.

## 4. Sample ratio mismatch (SRM)

If you planned 50/50 and got 5,200 vs 4,800, something is broken (assignment bug, redirects losing users, bots, exposure logged in one arm only). Check with a chi-square goodness-of-fit test:

```
expected = (n_a + n_b) / 2
chi2 = (n_a - expected)^2 / expected + (n_b - expected)^2 / expected     (1 degree of freedom)
p = erfc( sqrt(chi2 / 2) )
```

5,200 vs 4,800: expected 5,000, chi2 = 16, p ~ 0.00006 -> SRM. Common threshold: p < 0.001 = stop and debug; do not interpret results.

```js
const srmP = (a, b) => { const e = (a + b) / 2; const chi = ((a - e) ** 2 + (b - e) ** 2) / e; return erfc(Math.sqrt(chi / 2)); };
// erfc: use a stats library, or Python: math.erfc
```

Check on day 1-2 (catch bugs early) and at the end.

## 5. Peeking and stopping

With a fixed-horizon test, looking at p-values daily and stopping at the first p < 0.05 raises the real false-positive rate far above 5% (with many looks it can exceed 20-30%). Options:
1. **Fixed horizon** (default): decide n and duration up front; look only for SRM and guardrail emergencies; analyze once at the end.
2. **Sequential testing** designed for continuous monitoring: group-sequential designs with alpha spending (O'Brien-Fleming), mSPRT / always-valid p-values (as used by several experimentation platforms). Use your platform's implementation; do not improvise.
3. **Emergency stop** is allowed for harm: a guardrail breach (errors, payments failing) stops the test regardless of the primary metric.

Run in **whole weeks** even if n is reached earlier: weekday/weekend behavior differs.

## 6. Analysis

For conversion metrics with large enough n (each arm has >= ~10 conversions and non-conversions per cell; in practice far more):

```
diff = p_t - p_c
se   = sqrt( p_c(1-p_c)/n_c + p_t(1-p_t)/n_t )
95% CI = diff +- 1.96 * se
z = diff / sqrt( pbar(1-pbar) * (1/n_c + 1/n_t) ),  pbar = pooled rate
```

Example: control 132/548 = 24.1%, treatment 166/542 = 30.6%. diff = +6.5 pts; se = 0.0269; CI = +1.2 to +11.8 pts -> significant at 0.05; effect plausibly anywhere from small to large. Report the CI, not just "significant".

Rules:
- Report the primary metric result first, exactly as pre-registered. Secondary metrics and segments are hypotheses for the next test, not findings (multiple comparisons).
- Guardrails: check each for significant harm; a small non-significant drop on a guardrail with a wide CI is "not detected", not "safe" - say so.
- Novelty effects: for UI changes users see repeatedly, compare week 1 vs later weeks.
- Ratio metrics per user when randomizing by account need cluster-aware variance (delta method or bootstrap by account); use `data-analysis`.
- Variance reduction (CUPED, using pre-period behavior) can cut required n substantially on mature products; use the platform's implementation.

## 7. Decision table

| Primary | Guardrails | Decision |
|---|---|---|
| Significant positive | No significant harm | Ship |
| Significant positive | Significant harm | Do not ship as is; investigate trade-off; maybe a new variant |
| Not significant | No harm | Keep control (or ship for non-metric reasons, stated explicitly); record CI |
| Significant negative | - | Keep control; record the learning |
| SRM detected | - | Invalid; fix and rerun |

Every result goes in the experiment log with: hypothesis, dates, n per arm, SRM p, primary effect + CI, guardrails, decision, learning, next step.

## 8. Low-traffic alternatives

When the sample-size script says months:
- **Bigger swing:** test a substantially different experience (bigger MDE).
- **Move upstream:** test where traffic is higher (landing page vs pricing page) with a metric that still predicts value.
- **Better metric:** a more sensitive leading metric that correlates with the outcome (e.g. "first project created" instead of "paid conversion").
- **Ship and monitor:** release behind a flag, compare before/after with care (seasonality, launches), and add qualitative signal - 5-10 user sessions or interviews.
- **Painted door / fake door:** measure interest before building (with honest messaging when clicked).
- **Five-second and preference tests** for copy and visuals (`copywriting`).

Be explicit in the log that these are weaker evidence than a powered A/B test.

## 9. Pre-launch checklist

- [ ] Experiment doc complete; decision rule written
- [ ] Sample size computed; duration in whole weeks; <= ~6 weeks
- [ ] Assignment hashed, sticky, at divergence point; exposure event fires
- [ ] Internal/test traffic excluded
- [ ] Flag can turn the variant off instantly
- [ ] Primary and guardrail dashboards built before start
- [ ] SRM check scheduled for day 2
- [ ] No other experiment on the same surface
