---
name: ml-research
description: Use when training or evaluating a neural network or RL agent, reproducing a paper result, comparing two models or algorithms, tuning hyperparameters, when a loss is NaN/flat/diverging or an RL agent is not learning, when deciding how many seeds or how much compute an experiment needs, or when the user is learning deep RL (DQN, PPO, SAC) and wants to implement it.
---

# ML Research

## Overview

An ML experiment is a measurement. Its value is how much you can trust the number it produces - which depends on a working baseline, a fixed protocol, enough seeds, and a record of exactly what ran.

**Core principle:** Smallest experiment that can falsify the hypothesis, baseline first, everything logged, uncertainty always reported.

## When to Use

- Implementing/training a model or RL agent (from scratch or from a paper)
- "Why is my loss NaN / not going down / my agent stuck at random?"
- "Is method A better than B?", "how many seeds do I need?"
- Planning a reproduction (hand-off from `reading-papers`)
- Learning deep RL by building it: start with `references/dqn-minimal.py`

**When NOT to use:**
- Quick throwaway demo where the number does not matter -> `rapid-prototyping` (but its "ML toy" rules still say: overfit a batch first)
- Tabular data question answered by analysis, not training -> `data-analysis`
- Shipping an LLM feature (prompting, RAG, evals of a product) -> `building-ai-features`

## The Iron Law

```
NO RESULT CLAIM WITHOUT: A WORKING BASELINE, A FIXED EVAL PROTOCOL, >1 SEED, AND A LOGGED CONFIG
```

"Method B gets 0.83" means nothing without "baseline A gets 0.80 +/- 0.02 under the same protocol, 5 seeds, config at runs/2026-12-04-b/config.json". A single-seed comparison is an anecdote; say so if that is all you have.

## The Process

Create a todo per step. Do not skip ahead: each step exists because the next one is uninterpretable without it.

### Step 1 - Write the hypothesis and the decision

One sentence each, before code:
- **Hypothesis:** "Double DQN reduces Q-value overestimation and improves final return on CartPole vs DQN at 100k steps."
- **Metric + protocol:** "Mean greedy return over 10 held-out eval episodes at end of training; 5 seeds; IQM + 95% bootstrap CI."
- **Decision:** "If the CI of the difference excludes 0, adopt; else keep DQN (simpler)."
- **Budget:** "<= 30 CPU-minutes total."

If you cannot write the decision, you are exploring - fine, but label results exploratory.

### Step 2 - Minimal experiment

Shrink until a run takes seconds to minutes: smallest dataset slice, smallest env (CartPole before Atari, MNIST/CIFAR subset before ImageNet), smallest model that could show the effect. Scale only after the small version behaves.

### Step 3 - Baseline first

Get a known-good number before your idea: published baseline, a library implementation (CleanRL, Stable-Baselines3, timm, HF), or the trivial baselines (predict majority class / mean; random policy; linear model). If your baseline does not match its reference number, **your pipeline is broken** - fix that before anything else.

### Step 4 - Overfit a tiny batch

Train on 1-10 examples (or one fixed batch) until loss ~ 0 / accuracy 100%. If it cannot, the bug is in the model, loss, labels or optimizer - not "needs more data". RL analog: a trivial env (constant reward, 1-step bandit) where the correct value is known; check the critic converges to it.

### Step 5 - Scale gradually

Full data, then bigger model, then longer runs. One change at a time. Keep the loss/metric curves of each step to compare shapes.

### Step 6 - Reproducibility record (every run)

- **Seeds:** python, numpy, torch, env (`env.reset(seed=...)`, `env.action_space.seed(...)`). Deterministic flags only when debugging (they cost speed).
- **Config:** one dict/dataclass/YAML, saved with the run. No hyperparameter that is only in code.
- **Versions:** git commit + dirty flag, python, torch, CUDA, key libs.
- **Data:** SHA-256 of each data file (or dataset version tag), split definitions.
- **Output dir per run:** `runs/<date>-<name>-s<seed>/{config.json,metrics.jsonl,ckpt/}`.

Tested helpers (torch 2.15, numpy 2.5):

```python
import hashlib, json, os, platform, random, subprocess, sys, time
import numpy as np, torch

def seed_everything(seed: int, deterministic: bool = False) -> None:
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)   # also seeds CUDA
    if deterministic:
        torch.use_deterministic_algorithms(True)
        torch.backends.cudnn.benchmark = False
        os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")

def sha256_file(path: str, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while block := f.read(chunk):
            h.update(block)
    return h.hexdigest()

def run_record(config: dict, data_paths: list[str]) -> dict:
    def git(*args):
        try: return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout.strip()
        except Exception: return None
    return {"time": time.strftime("%Y-%m-%dT%H:%M:%S"), "git_commit": git("rev-parse", "HEAD"),
            "git_dirty": bool(git("status", "--porcelain")), "python": sys.version.split()[0],
            "platform": platform.platform(), "torch": torch.__version__, "numpy": np.__version__,
            "data_sha256": {p: sha256_file(p) for p in data_paths}, "config": config}

class JsonlLogger:                               # one JSON object per line; line-buffered survives crashes
    def __init__(self, path: str):
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        self.f = open(path, "a", buffering=1)
    def log(self, **row) -> None:
        self.f.write(json.dumps(row) + "\n")
```

### Step 7 - Experiment tracking

| Scale | Use |
|---|---|
| Solo, < ~50 runs | JSONL per run + `runs/index.csv` (run_id, hypothesis, config hash, seed, final metric, notes). Load with pandas/duckdb. |
| Many runs, sweeps, team | W&B (`wandb.init(project=..., config=cfg)`, `wandb.log({...}, step=...)`) or MLflow (`mlflow.log_params`, `mlflow.log_metric`) |

Either way also keep a human **lab notebook** (`docs/research-log.md` or the Jarvis brain page `research/<project>`): date, hypothesis, what ran, result, what it means, next step. Negative results go in too.

### Step 8 - Evaluation protocol

Fix before looking at test results:
- Splits: train / validation (tuning, early stopping, model selection) / test (touched once at the end). Time series and grouped data: split by time / group.
- RL: separate eval episodes with a greedy (or deterministic) policy, fixed eval seeds, report what is averaged (last N training episodes vs dedicated eval). Count environment steps (and frames vs agent steps with frame skip).
- Same protocol, same budget (steps, tuning trials) for baseline and proposal.

### Step 9 - Statistics across seeds

- Report mean (or IQM) **with a CI**, the number of seeds, and what the interval is. Std describes spread; a CI describes uncertainty of the mean. Never leave shaded regions undefined.
- n is small (3-10): t-interval or bootstrap; compare with Welch's t-test or, better, a bootstrap CI of the difference. Report effect size, not just p.
- **Deep RL:** follow Agarwal et al. 2021, "Deep RL at the Edge of the Statistical Precipice" (NeurIPS 2021 outstanding paper, `rliable`): aggregate over runs x tasks with **IQM** (mean of middle 50%), **stratified bootstrap CIs**, **performance profiles**, **probability of improvement**, optimality gap. Median across tasks has large uncertainty even with many runs.

Tested numpy-only IQM + stratified bootstrap (agrees with `rliable` to 2-3 decimals on the same data):

```python
import numpy as np
from scipy import stats

def iqm(scores: np.ndarray) -> float:                  # scores: (num_runs, num_tasks)
    return float(stats.trim_mean(scores.reshape(-1), proportiontocut=0.25))

def stratified_bootstrap_ci(scores, stat=iqm, reps=2000, conf=0.95, seed=0):
    rng = np.random.default_rng(seed)
    n_runs, n_tasks = scores.shape
    boots = np.empty(reps)
    for i in range(reps):                              # resample runs independently per task
        idx = rng.integers(0, n_runs, size=(n_runs, n_tasks))
        boots[i] = stat(np.take_along_axis(scores, idx, axis=0))
    lo, hi = np.quantile(boots, [(1 - conf) / 2, (1 + conf) / 2])
    return stat(scores), float(lo), float(hi)
```

`rliable` 1.2.0 pins `arch<8`; arch 7.x fails to import with pandas 3.x. Install `pip install rliable "pandas<3"` in its own venv, or use the numpy version above. See `references/statistics-for-experiments.md` for the rliable calls, t-intervals, Welch, and how many seeds to run.

### Step 10 - Compute budget

Before a sweep: (time per run) x (seeds) x (configs) x (1.5 for reruns). Examples: 90 s/run x 5 seeds x 4 configs x 1.5 = 45 min. If over budget: fewer configs (coarse-to-fine, log-scale LR grid), shorter runs with early-curve checks, smaller env. Record actual compute in the log - papers must report it, and you will need it to plan the next round.

### Step 11 - Debug training (when curves look wrong)

Use `references/pytorch-training-checklist.md` (supervised) and the debugging table in `references/deep-rl.md` (RL). The fast triage:

| Symptom | First checks |
|---|---|
| Loss NaN/inf | LR too high; log(0) / div by 0; fp16 overflow; bad inputs (NaN in data); missing grad clip |
| Loss flat from step 0 | zero_grad/step order; requires_grad false / frozen params; wrong loss target; LR too low; dead ReLUs; data/labels shuffled independently |
| Train down, val up | overfitting or leakage gone the other way (train/val distribution differ); regularize, more data, early stop on val |
| Val >> train | dropout/augmentation only in train (expected small gap) or val leaked into train |
| Noisy, no trend | batch too small, LR too high, labels noisy; check gradient norm |
| Good metric, bad samples | metric bug; eval on wrong split; check a few predictions by eye |

Always log: loss, metric, learning rate, global gradient norm (before clipping), parameter norm, throughput. RL adds: episode return, episode length, Q-values or value estimates, policy entropy, KL / clip fraction (PPO), epsilon.

## Worked Example - DQN on CartPole (real run)

Hypothesis: the single-file DQN in `references/dqn-minimal.py` learns CartPole-v1 (random policy ~20 return; max 500).

1. Minimal experiment: CartPole, 2x128 MLP, 50-100k steps, CPU, ~1.5-3 min/run.
2. Baseline: random policy return ~ 20 (episodes of a random policy end in ~20 steps).
3. Overfit check analog: loss falls after `learning_starts`; Q-values bounded (gamma 0.99 -> max Q ~ 100).
4. Run 3 seeds, log JSONL, eval 10 greedy episodes on held-out seeds.
5. Results and the honest reading are recorded at the bottom of `dqn-minimal.py`: it learns on every seed (far above random), but final performance varies a lot across seeds - textbook DQN instability, which is why the protocol demands several seeds and an interval.

Actual result (5 seeds, defaults, 100k steps): greedy eval mean 399 (95% t-CI 223-575), IQM 431; seeds 1, 3, 4 at 500, seeds 2 and 5 at 293 and 203 after peaking near 500.

Bad report: "DQN solves CartPole (500!)" - quoting the best seed. Good report: "5 seeds, eval mean 399 (95% CI 223-575); learns on all seeds, solves it on 3/5; unstable late in training; next: Double vs vanilla DQN (`--double 0`), 10 seeds each, bootstrap CI of the difference."

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "One seed is enough to see if it works" | Fine for a smoke test. Not for "A beats B". RL seed variance often exceeds algorithm differences. |
| "I'll skip the baseline, the paper reports it" | Their number under their pipeline. If you cannot reproduce it, your comparison is meaningless. |
| "It must need more training" | First overfit a tiny batch. If that fails, more training will not help. |
| "I tuned on the test set just a little" | Then it is a validation set and you have no test set. Re-split. |
| "Logging versions is overhead" | Re-running a result you cannot reproduce costs far more. Helpers above are 30 lines. |
| "Shaded area = std, everyone does it" | Say which. For a comparison, show a CI of the mean or of the difference. |
| "Change LR, batch size and arch together to save time" | Then you cannot attribute the effect. One change at a time while debugging. |
| "The curve looks better" | Compare the decided metric at the decided point with intervals; curves invite cherry-picking. |

## Red Flags - STOP

- Comparing methods with different budgets, eval protocols, or tuning effort
- Reporting the best seed, or the best checkpoint chosen by test performance
- No baseline number in the same codebase
- You changed code mid-sweep and are mixing runs
- A run's config is not on disk
- Loss is NaN and you are lowering the LR without finding where the NaN starts
- RL agent "learns" but returns in eval differ wildly from training returns (eval bug or epsilon left on)
- You do not know how many env steps (vs frames) your result used

## Quick Reference

| Step | Tool / artifact |
|---|---|
| Hypothesis + decision | lab notebook entry |
| Baseline | library impl or trivial baseline, same pipeline |
| Overfit | 1 batch, loss -> 0 |
| Seeds | `seed_everything`, env seeds, >= 3 smoke / >= 5-10 claims |
| Tracking | JSONL + index.csv, or W&B/MLflow |
| Stats | mean/IQM + 95% CI; RL: rliable-style IQM, stratified bootstrap |
| Budget | time/run x seeds x configs x 1.5 |
| Debug | `references/pytorch-training-checklist.md`, `references/deep-rl.md` |

## Integration

- **Before:** `reading-papers` (reproduce plan, hyperparameters with page pointers), `math-reasoning` (derivations), `deep-research` (what the SOTA baseline is).
- **During:** `systematic-debugging` for training bugs (hypothesis -> minimal test); `data-analysis` for analyzing run logs; `rapid-prototyping` for a throwaway toy before a real experiment.
- **After:** `verification-before-completion` before claiming a result; `explaining-visually` to explain the algorithm; `tutoring` for learning sequences (e.g. bandits -> Q-learning -> DQN -> PPO).
- **Jarvis:** plot curves across seeds with `show_artifact` kind `chart` (Vega-Lite line + errorband; spec pattern in `data-analysis`), results tables as kind `table`. Record each finished experiment in the brain (`brain_put`, slug `research/<project>/<date>-<name>`).
- **References:** `references/deep-rl.md`, `references/dqn-minimal.py`, `references/pytorch-training-checklist.md`, `references/statistics-for-experiments.md`.

---
Skill format (Iron Law, rationalizations, red flags) follows obra/superpowers conventions (MIT).
