# Deep RL Reference

From MDPs to DQN, PPO and SAC: the equations, the details papers leave out, and a symptom -> cause table. Hyperparameters marked (verified) were checked against the original paper or official code on 2026-12-04.

## 1. MDP recap

- MDP: states S, actions A, transition P(s'|s,a), reward r(s,a), discount gamma in [0,1).
- Return: `G_t = sum_k gamma^k r_{t+k}`. Policy `pi(a|s)`.
- Value: `V^pi(s) = E[G_t | s_t = s]`; action-value: `Q^pi(s,a) = E[G_t | s_t = s, a_t = a]`.
- Advantage: `A^pi(s,a) = Q^pi(s,a) - V^pi(s)`.
- Bellman expectation: `Q^pi(s,a) = E[r + gamma * E_{a'~pi} Q^pi(s',a')]`.
- Bellman optimality: `Q*(s,a) = E[r + gamma * max_a' Q*(s',a')]`; optimal policy acts greedily on Q*.
- **Terminated vs truncated** (gymnasium API): `terminated` = true end of the MDP (bootstrap value is 0); `truncated` = time limit or external cutoff (the state still has value; bootstrap from `V(s')`). Treating truncation as termination is one of the most common silent bugs.
- On-policy (data from the current policy: REINFORCE, A2C, PPO) vs off-policy (any behavior data: Q-learning, DQN, SAC). Off-policy reuses data (sample-efficient); on-policy is often simpler and more stable.

## 2. Tabular Q-learning

```
Q(s,a) <- Q(s,a) + alpha * (r + gamma * (1 - terminated) * max_a' Q(s',a') - Q(s,a))
```

Off-policy TD control; converges to Q* in the tabular case with sufficient exploration and decaying step sizes. Behavior: epsilon-greedy. Learn it on FrozenLake/Taxi before DQN: you can print the whole Q-table.

## 3. DQN (Mnih et al. 2015, Nature 518:529-533)

Neural Q-function trained by regression to a bootstrapped target. Two stabilizers: **experience replay** (break correlation, reuse data) and a **target network** (a lagged copy that makes the target quasi-stationary).

Loss on a minibatch from replay D:

```
y = r + gamma * (1 - terminated) * max_a' Q_target(s', a')
L = Huber(Q(s, a) - y)
```

Atari setup and hyperparameters (verified against the paper's Methods text and DeepMind's released `run_gpu` script; the paper's Extended Data Table 1 is an image):

| Item | Value |
|---|---|
| Optimizer | RMSProp, lr 0.00025, gradient momentum 0.95, squared-gradient momentum 0.95, min squared gradient 0.01 |
| Minibatch | 32 |
| Replay memory | 1,000,000 most recent frames |
| Replay start size | 50,000 frames of random policy before learning |
| Target network update | every 10,000 updates (`target_q=10000` in run_gpu) |
| Update frequency | one gradient update every 4 actions |
| Discount | 0.99 |
| Epsilon | linear 1.0 -> 0.1 over first 1,000,000 frames, then 0.1; evaluation at 0.05 |
| Action repeat (frame skip) | 4 |
| Agent history (frame stack) | 4 frames of 84x84 grayscale (max over 2 consecutive raw frames to remove flicker) |
| No-op starts | up to 30 random no-ops at episode start (evaluation) |
| Reward clipping | positive -> +1, negative -> -1 |
| Error clipping | clip TD error term to [-1, 1] == Huber loss (absolute-value loss outside (-1, 1)) |
| Training length | 50 million frames |
| Network | conv 32x8x8 s4 -> conv 64x4x4 s2 -> conv 64x3x3 s1 -> fc 512 -> |A| |

Note on units: "frames" vs "agent steps" differ by the frame skip (4). Always state which.

Small-env version (CartPole): no frame stack, no reward clipping, MLP, replay 1e4-1e5, target update every few hundred steps, Adam 2.5e-4 to 1e-3. See `dqn-minimal.py`.

## 4. DQN extensions

**Double DQN** (van Hasselt, Guez, Silver; arXiv 1509.06461, AAAI 2016). `max` over a noisy estimate overestimates. Decouple selection and evaluation:
```
a* = argmax_a' Q_online(s', a');   y = r + gamma * (1 - terminated) * Q_target(s', a*)
```
One-line change; implemented behind `--double` in `dqn-minimal.py`.

**Dueling networks** (Wang et al.; arXiv 1511.06581, ICML 2016). Split the head: `Q(s,a) = V(s) + (A(s,a) - mean_a' A(s,a'))`. Subtracting the mean makes V and A identifiable. Helps when many actions have similar value.

**Prioritized experience replay** (Schaul et al.; arXiv 1511.05952, ICLR 2016). Sample transition i with `P(i) = p_i^alpha / sum_k p_k^alpha`, `p_i = |delta_i| + eps` (proportional) or `1/rank(i)` (rank-based). Correct the bias with importance weights `w_i = (N * P(i))^-beta / max_j w_j`, beta annealed to 1. Paper's choices (verified): proportional alpha 0.6, beta0 0.4; rank-based alpha 0.7, beta0 0.5. Needs a sum-tree for O(log N) sampling. New transitions get max priority.

**Multi-step (n-step) targets:** `y = sum_{k=0}^{n-1} gamma^k r_{t+k} + gamma^n max_a' Q_target(s_{t+n}, a')` - stop the sum at a terminal. Faster reward propagation; slightly off-policy biased.

**Distributional (C51)** (Bellemare et al. 2017): learn the return distribution on 51 fixed atoms; cross-entropy to the projected Bellman target.

**Noisy Nets** (Fortunato et al. 2018): learned parametric noise in linear layers replaces epsilon-greedy.

**Rainbow** (Hessel et al.; arXiv 1710.02298, AAAI 2018) = Double + Prioritized + Dueling + multi-step + Distributional + Noisy. Verified settings: Adam lr 0.0000625 (= DQN lr / 4), Adam eps 1.5e-4, n = 3, 51 atoms on [-10, 10], proportional priority exponent 0.5, IS beta 0.4 -> 1.0, target period 32K frames, learning starts at 80K frames, Noisy sigma0 0.5. Ablation: prioritized replay and multi-step were the most crucial components.

## 5. Policy gradient / REINFORCE

Policy gradient theorem:
```
grad J(theta) = E_pi[ sum_t grad log pi_theta(a_t|s_t) * Psi_t ]
```
with `Psi_t` = return-to-go `G_t` (REINFORCE, Williams 1992), `G_t - b(s_t)` (baseline, same expectation, lower variance), `A(s_t,a_t)` (actor-critic). Implementation: loss = `-(log_prob * advantage.detach()).mean()`. Never let gradients flow from the policy loss into the advantage/baseline.

Variance is the enemy: use a learned baseline, normalize advantages, larger batches.

## 6. A2C / A3C

Mnih et al. 2016 (arXiv 1602.01783, ICML): parallel actors; A3C asynchronous, A2C its synchronous variant (batched envs). Loss:
```
L = -log pi(a|s) * A_hat  +  c_v * (V(s) - R_hat)^2  -  c_ent * H(pi(.|s))
```
n-step returns for `R_hat`, entropy bonus for exploration.

## 7. PPO (Schulman et al. 2017, arXiv 1707.06347)

Ratio `r_t(theta) = pi_theta(a_t|s_t) / pi_theta_old(a_t|s_t)`. Clipped surrogate (Eq. 7):
```
L_CLIP = E_t[ min( r_t * A_t , clip(r_t, 1 - eps, 1 + eps) * A_t ) ]
```
A pessimistic bound: once the ratio leaves `[1-eps, 1+eps]` in the direction that would improve the objective, the gradient is zero, so each update stays near the old policy. Combined objective (Eq. 9, maximized): `L_CLIP - c1 * L_VF + c2 * S[pi]`.

**GAE** (Schulman et al. 2015, arXiv 1506.02438), truncated form used by PPO (Eqs. 11-12):
```
delta_t = r_t + gamma * V(s_{t+1}) * (1 - terminated_{t+1}) - V(s_t)
A_t = delta_t + (gamma * lambda) * A_{t+1}   (computed backwards over the rollout)
returns_t = A_t + V(s_t)   (value targets)
```
lambda = 1: Monte Carlo (high variance); lambda = 0: one-step TD (high bias).

Algorithm: N actors x T steps -> compute GAE -> K epochs of minibatch SGD/Adam on the surrogate.

Paper hyperparameters (verified, Appendix A):

| | MuJoCo (Table 3) | Atari (Table 5) |
|---|---|---|
| Horizon T | 2048 | 128 |
| Adam stepsize | 3e-4 | 2.5e-4 x alpha (alpha annealed 1 -> 0) |
| Epochs K | 10 | 3 |
| Minibatch | 64 | 32 x 8 |
| gamma / lambda | 0.99 / 0.95 | 0.99 / 0.95 |
| Actors | 1 | 8 |
| Clip eps | 0.2 | 0.1 x alpha |
| VF coef c1 / entropy c2 | (no shared params, no entropy) | 1 / 0.01 |

### The 37 implementation details of PPO

Huang, Dossa, Raffin, Kanervisto, Wang, "The 37 Implementation Details of Proximal Policy Optimization", ICLR 2022 Blog Track (iclr-blog-track.github.io/2022/03/25/ppo-implementation-details/). 13 core + 9 Atari + 9 continuous-action + 5 LSTM + 1 MultiDiscrete = 37. The core 13:

1. Vectorized environments (N envs, one rollout buffer)
2. Orthogonal weight init, zero biases: hidden gain sqrt(2), policy output 0.01, value output 1
3. Adam epsilon 1e-5 (not PyTorch's 1e-8 default)
4. Linear learning-rate annealing to 0 (Atari from 2.5e-4, MuJoCo from 3e-4)
5. GAE (with correct bootstrapping at done)
6. Mini-batch updates over shuffled indices
7. Advantage normalization per minibatch
8. Clipped surrogate objective
9. Value-function loss clipping (the post cites later studies finding it does not help and may hurt; optional)
10. Overall loss = policy - c1 value + c2 entropy (sign conventions!)
11. Global gradient-norm clipping at 0.5
12. Debug variables: policy loss, value loss, entropy, approx KL, clip fraction, explained variance
13. Shared vs separate policy/value networks (shared CNN for Atari, separate MLPs for MuJoCo)

Atari extras: NoopReset, MaxAndSkip (4), EpisodicLife, FireReset, WarpFrame 84x84 gray, ClipReward (sign), FrameStack 4, shared Nature-CNN, scale pixels to [0, 1]. Continuous extras: Gaussian policy with state-independent log-std, independent action dims, separate networks, clip actions to bounds only when sending to the env (store the unclipped sample), observation normalization + clipping, reward scaling (by running std of discounted return) + clipping. Read the post before implementing PPO; CleanRL's `ppo.py` is the reference implementation it describes.

## 8. SAC (Haarnoja et al. 2018, arXiv 1801.01290 and 1812.05905)

Maximum-entropy off-policy actor-critic for continuous control: maximize `E[sum r + alpha * H(pi(.|s))]`.

- Two Q-networks, use the **minimum** for targets (clipped double-Q, also in TD3, Fujimoto et al. 2018).
- Soft target: `y = r + gamma * (1 - terminated) * (min_i Q_target_i(s', a') - alpha * log pi(a'|s'))`, `a' ~ pi(.|s')`.
- Actor: minimize `E[alpha * log pi(a|s) - min_i Q_i(s, a)]` with reparameterized tanh-Gaussian actions; correct log-prob for tanh: `log pi(a) = log N(u) - sum log(1 - tanh(u)^2 + eps)`.
- Automatic temperature: minimize `J(alpha) = E[-alpha * (log pi(a|s) + target_entropy)]`, target entropy `-dim(A)`.
- Polyak target update `theta_target <- tau * theta + (1 - tau) * theta_target`.

Verified (1812.05905 Table 1): Adam 3e-4, gamma 0.99, replay 1e6, 2 hidden layers x 256, batch 256, entropy target -dim(A), tau 0.005, target update interval 1, 1 gradient step per env step.

## 9. Implementation checklist (any deep RL algorithm)

- [ ] Env checked: random-policy return, episode length, observation/action ranges, reward scale
- [ ] `terminated` vs `truncated` handled in every target / GAE computation
- [ ] Seeds: torch, numpy, random, `env.reset(seed=)`, `action_space.seed()`; vector envs seeded per env
- [ ] Target computed under `torch.no_grad()` / `.detach()`
- [ ] Shapes: `(batch,)` vs `(batch, 1)` - a silent broadcast to `(batch, batch)` ruins the loss
- [ ] Action dtype/range: discrete int64 for `gather`; continuous clipped/squashed correctly
- [ ] Observation normalization (continuous control) with stats saved for eval
- [ ] Eval uses a separate env, deterministic/greedy policy, fixed seeds, no exploration noise
- [ ] Logged: return, length, loss terms, Q/V estimates, entropy, KL, clip fraction, grad norm, epsilon/alpha, SPS
- [ ] Compared to a reference implementation's curve (CleanRL, SB3) on the same env before trying new ideas
- [ ] >= 5 seeds before any claim; aggregate with IQM + bootstrap CIs (Agarwal et al. 2021)

## 10. Debugging RL (symptom -> likely cause)

| Symptom | Likely causes (check in order) |
|---|---|
| Return stays at random-policy level | no learning updates actually running (learning_starts > total steps, optimizer not stepping); reward never observed (sparse reward, exploration); wrong action mapping; obs not changing (env reset bug) |
| Q-values grow without bound | missing `(1 - terminated)`; target net not used / updated every step; gamma too close to 1 for the horizon; reward scale large (clip/scale rewards); LR too high |
| Q-values collapse to a constant | dead network (ReLU), LR too high then stuck; reward always 0; target uses `.max()` on wrong dim |
| Learns then collapses (catastrophic forgetting) | DQN instability: lower LR, larger replay, slower target updates, Double DQN, Huber loss, grad clipping; PPO: LR too high, too many epochs, no LR annealing |
| Good training return, bad eval return | eval still uses epsilon/noise or training-mode layers; obs normalization stats not applied at eval; eval env differs (time limit, wrappers) |
| Return improves only on some seeds | normal variance at small budgets; also sensitive hyperparameters - report all seeds, use more |
| PPO entropy collapses early | entropy coef too low; advantages not normalized; LR too high; reward scale huge |
| PPO approx KL large (> ~0.02-0.05) / clip fraction > ~0.3 | LR too high, too many epochs or too small minibatches |
| Value loss huge, explained variance ~ 0 or negative | unnormalized returns, missing reward scaling, wrong bootstrap at truncation, value head shares too much with policy |
| SAC alpha explodes or goes to 0 | wrong sign in alpha loss; target entropy wrong (should be -dim(A)); using alpha not log_alpha as the parameter |
| NaN | log of 0 probability (add eps; use log_softmax / distributions' log_prob), tanh correction without eps, exploding grads (clip) |
| Works on CartPole, fails on Atari | missing wrappers (frame skip, max-pool, stack, reward clip, life loss, fire reset); frames vs steps budget confusion |
| Very slow wall-clock | per-step Python overhead; use vectorized envs, `torch.set_num_threads(1)` for tiny nets, batch inference |

## 11. Learning path

Bandits (epsilon-greedy, UCB) -> tabular Q-learning (FrozenLake) -> DQN (CartPole, `dqn-minimal.py`) -> Double/Dueling -> REINFORCE (CartPole) -> A2C -> PPO (CartPole, then a MuJoCo task) -> SAC (Pendulum, then HalfCheetah). Hand multi-session learning plans to `tutoring`; for derivations (policy gradient theorem, GAE as exponentially weighted TD), use `math-reasoning`.
