# PyTorch Training Checklist

Run top to bottom for every new model or pipeline. Snippets tested with torch 2.15.0 (CPU), Python 3.13, 2026-12-04.

## A. Before training

- [ ] **Look at the data.** Print 5-10 raw examples and their labels after the full preprocessing pipeline (the tensors the model sees, not the files). Images: save a grid. Text: decode token ids back to strings.
- [ ] **Label distribution and majority-class baseline** known (accuracy of always predicting the most common class).
- [ ] **Splits are disjoint** (hash or id overlap check), and split by group/time where leakage is possible.
- [ ] **Normalization stats computed on train only**, saved, reused at eval.
- [ ] **Shapes and dtypes** printed once for a batch: inputs, targets, model output. CE expects logits `(N, C)` and int64 targets `(N,)`; BCE-with-logits expects float targets of the same shape as logits.
- [ ] **Initial loss sanity:** CE with C balanced classes at init should be about `ln(C)` (2 classes: 0.693). Far off -> wrong loss, wrong targets, or init/scale problem.
- [ ] **Seeds set and config saved** (`seed_everything`, `run_record` in the SKILL).

```python
with torch.no_grad():
    init_loss = F.cross_entropy(model(X), y).item()   # tested: 0.751 vs ln(2) = 0.693 on a 2-class toy
```

## B. Overfit one batch (mandatory)

```python
import copy, torch, torch.nn.functional as F

def overfit_one_batch(model, xb, yb, steps=300, lr=1e-2):
    m = copy.deepcopy(model); opt = torch.optim.Adam(m.parameters(), lr=lr)
    for _ in range(steps):
        loss = F.cross_entropy(m(xb), yb)
        opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
    return loss.item(), (m(xb).argmax(1) == yb).float().mean().item()
# tested: 16 examples, MLP 20-64-2 -> loss 0.0000, acc 1.00
```

Cannot reach ~0 loss on 1-16 examples? Bug in model/loss/labels/optimizer. Do not proceed.

## C. The training step (canonical order)

```python
model.train()
for xb, yb in loader:
    xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
    with torch.autocast(device_type=device.type, dtype=torch.bfloat16, enabled=use_amp):
        loss = loss_fn(model(xb), yb)
    optimizer.zero_grad(set_to_none=True)
    loss.backward()
    grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)  # returns PRE-clip norm
    optimizer.step()
    scheduler.step()          # per-step schedulers; per-epoch ones go after the epoch
```

Checks:
- [ ] `zero_grad` every step (or deliberately accumulate and divide loss by accumulation steps)
- [ ] `scheduler.step()` after `optimizer.step()`
- [ ] fp16 needs `torch.amp.GradScaler`; bf16 usually does not
- [ ] Loss is a scalar mean, not a sum that scales with batch size (unless intended)
- [ ] No `.item()` / `.cpu()` inside the hot loop except for logging every N steps (forces sync)

## D. Evaluation

```python
model.eval()
with torch.no_grad():       # or torch.inference_mode()
    ...
model.train()
```

- [ ] `model.eval()` (dropout off, batchnorm uses running stats) and back to `train()` afterwards
- [ ] Eval on the validation set during development; test set once at the end
- [ ] Metric computed over the full set (not averaged per batch when batches differ in size, unless weighted)
- [ ] Look at 10 predictions by eye, especially errors

## E. What to log every N steps

| Quantity | Why |
|---|---|
| train loss (smoothed) | trend |
| val loss + metric | generalization |
| learning rate | schedulers fail silently |
| global grad norm (pre-clip) | explosions, vanishing, clipping always active = LR too high |
| parameter norm / update-to-weight ratio (~1e-3 is a common heuristic) | dead or exploding layers |
| throughput (samples/s), GPU memory | data-loader bottlenecks |
| a few sample predictions | metric bugs |

```python
def grad_norm(model) -> float:
    norms = [p.grad.detach().norm(2) for p in model.parameters() if p.grad is not None]
    return torch.norm(torch.stack(norms), 2).item()
```

## F. Learning-rate range test (LR finder)

From Smith, "Cyclical Learning Rates for Training Neural Networks" (arXiv 1506.01186): increase LR exponentially from tiny to large over ~100-300 steps, record smoothed loss, stop when it explodes. Pick an LR roughly 10x below the loss minimum (a heuristic, then confirm with 2-3 short runs).

```python
import copy, math, torch, torch.nn.functional as F

def lr_range_test(model, X, y, lr_min=1e-6, lr_max=1.0, steps=100, batch=64, beta=0.9):
    m = copy.deepcopy(model); opt = torch.optim.SGD(m.parameters(), lr=lr_min, momentum=0.9)
    gamma = (lr_max / lr_min) ** (1 / steps); lrs, losses, avg, best = [], [], 0.0, float("inf")
    for i in range(steps):
        idx = torch.randint(0, len(X), (batch,))
        loss = F.cross_entropy(m(X[idx]), y[idx])
        avg = beta * avg + (1 - beta) * loss.item(); smooth = avg / (1 - beta ** (i + 1))
        lrs.append(opt.param_groups[0]["lr"]); losses.append(smooth)
        if smooth > 4 * best or not math.isfinite(smooth):
            break
        best = min(best, smooth)
        opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
        for g in opt.param_groups:
            g["lr"] *= gamma
    return lrs, losses
```

Plot `losses` vs `lrs` on log-x (Vega-Lite line chart via `show_artifact`).

## G. Debugging table

| Symptom | Check |
|---|---|
| NaN / inf loss | run a few steps under `torch.autograd.detect_anomaly()` (slow) to find the op (tested: reports `SqrtBackward0 returned nan`); log/sqrt/div of 0 or negatives; LR too high; fp16 overflow -> bf16 or GradScaler; NaN in inputs (`torch.isnan(xb).any()`) |
| Loss flat at ln(C) | gradients not reaching params (`requires_grad`, `detach`, frozen layers, wrong optimizer param list); LR way too low; labels shuffled independently of inputs |
| Loss decreasing very slowly | LR too low (range test); bad init; missing normalization of inputs; too much weight decay |
| Loss oscillates / spikes | LR too high; batch too small; no warmup for transformers/Adam; bad samples (find them by logging per-sample loss) |
| Train ok, val bad from the start | preprocessing differs between train and val; eval mode forgotten; distribution shift; leakage in the other direction |
| Val worse over time while train improves | overfitting: augmentation, weight decay, dropout, early stopping on val, more data |
| GPU underutilized | data loader: `num_workers`, `pin_memory=True`, larger batches, precompute transforms |
| Results differ between runs with same seed | nondeterministic kernels (cuDNN, atomics), data-loader worker seeding, `torch.use_deterministic_algorithms(True)` to confirm |
| Model ignores an input feature | feature scale differs by orders of magnitude; feature dropped in preprocessing |

## H. Before you report a number

- [ ] Same protocol and budget as the baseline
- [ ] >= 3 seeds (smoke) / >= 5 (claims), mean +/- CI
- [ ] Checkpoint chosen by validation, not test
- [ ] Config, git commit, data hashes saved next to the result
- [ ] Use `verification-before-completion`: rerun the eval command and read its output before claiming
