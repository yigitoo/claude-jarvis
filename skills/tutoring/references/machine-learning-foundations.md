# Domain map: machine learning foundations -> deep reinforcement learning

Part of the `tutoring` skill. The path from "knows some Python and math" to reading and implementing DQN and PPO. Notation follows Sutton and Barto (2nd ed., 2018). For papers use `reading-papers`; for experiments use `ml-research`; for derivations `math-reasoning`.

## Prerequisite graph

```mermaid
graph TD
  PY[Python + NumPy] --> MLB[ML basics: loss, gradient descent, train/val/test, overfitting]
  LA[Linear algebra: vectors, matrices, gradients] --> MLB
  CA[Calculus: chain rule, partial derivatives] --> MLB
  PR[Probability: expectation, variance, conditional] --> MLB
  MLB --> NN[Neural nets: MLP, backprop, SGD/Adam, PyTorch]
  PR --> BAN[Bandits: exploration vs exploitation]
  BAN --> MDP[MDPs: states, actions, rewards, transitions, discount]
  MDP --> VF[Returns, policies, V and Q]
  VF --> BELL[Bellman expectation and optimality equations]
  BELL --> DP[Dynamic programming: policy evaluation, policy iteration, value iteration]
  BELL --> MC[Monte Carlo methods]
  BELL --> TD[TD learning: TD0, SARSA, Q-learning]
  MC --> TD
  TD --> FA[Function approximation; the deadly triad]
  NN --> FA
  FA --> DQN[DQN: replay buffer, target network]
  DQN --> DQNX[Double, Dueling, Prioritized replay, Rainbow]
  VF --> PG[Policy gradient theorem, REINFORCE, baselines]
  NN --> PG
  PG --> AC[Actor-critic, advantage, A2C/A3C, GAE]
  TD --> AC
  AC --> TRPO[Trust regions: TRPO]
  TRPO --> PPO[PPO: clipped surrogate objective]
  AC --> CONT[Continuous control: DDPG, TD3, SAC]
  DQN --> CONT
```

Typical durations for a motivated learner with the math in place: ML basics + neural nets 3-5 weeks; tabular RL (bandits to Q-learning) 3-4 weeks; DQN 1-2 weeks; policy gradients to PPO 2-3 weeks. Do not skip tabular RL: every deep RL bug is easier to understand after implementing the tabular version.

## Core concepts and key equations

| Concept | One sentence / equation |
|---|---|
| MDP | (S, A, p(s', r given s, a), gamma): the next state and reward depend only on the current state and action (Markov property). |
| Return | G_t = R_{t+1} + gamma R_{t+2} + gamma^2 R_{t+3} + ... |
| Policy | pi(a given s): how the agent picks actions. |
| State value | v_pi(s) = E_pi[G_t given S_t = s]. |
| Action value | q_pi(s, a) = E_pi[G_t given S_t = s, A_t = a]. |
| Bellman expectation | v_pi(s) = sum_a pi(a given s) sum_{s', r} p(s', r given s, a) [r + gamma v_pi(s')]. |
| Bellman optimality | q*(s, a) = sum_{s', r} p(s', r given s, a) [r + gamma max_a' q*(s', a')]. |
| Value iteration | Apply the optimality backup to every state until values stop changing; act greedily. |
| TD error | delta_t = R_{t+1} + gamma V(S_{t+1}) - V(S_t). |
| SARSA (on-policy) | Q(S, A) += alpha [R + gamma Q(S', A') - Q(S, A)], with A' the action actually taken next. |
| Q-learning (off-policy) | Q(S, A) += alpha [R + gamma max_a Q(S', a) - Q(S, A)]. |
| Deadly triad | Function approximation + bootstrapping + off-policy learning can diverge (Sutton and Barto, ch. 11). |
| DQN | Q-learning with a neural network, an experience replay buffer (breaks correlation) and a periodically updated target network (stabilizes the bootstrap target). |
| Double DQN | Select the next action with the online network, evaluate it with the target network: reduces max-induced overestimation. |
| Policy gradient theorem | grad J(theta) is proportional to E_pi[q_pi(S, A) grad log pi(A given S, theta)]. |
| REINFORCE | theta += alpha G_t grad log pi(A_t given S_t); subtracting a baseline b(s) keeps it unbiased and lowers variance. |
| Advantage | A(s, a) = q(s, a) - v(s): how much better than average this action was. |
| GAE | Exponentially weighted sum of TD errors, lambda trades bias vs variance. |
| PPO-clip | Maximize E[min(r_t A_t, clip(r_t, 1 - eps, 1 + eps) A_t)], r_t = pi_theta(a given s) / pi_old(a given s): a cheap trust region. |

In LaTeX for artifacts and notes (see `math-reasoning` for conventions):

```latex
q_*(s,a) = \sum_{s',r} p(s',r \mid s,a)\,\bigl[r + \gamma \max_{a'} q_*(s',a')\bigr]
L^{\text{CLIP}}(\theta) = \hat{\mathbb{E}}_t\bigl[\min\bigl(r_t(\theta)\hat{A}_t,\ \operatorname{clip}(r_t(\theta), 1-\epsilon, 1+\epsilon)\hat{A}_t\bigr)\bigr]
```

## Classic pitfalls

| Pitfall | Contrast case / fix |
|---|---|
| Confusing V and Q | V scores a state under a policy; Q scores a state-action pair. Greedy action selection needs Q (or V plus a model). |
| SARSA vs Q-learning treated as the same | Cliff walking (Sutton and Barto, Example 6.6): SARSA learns the safer path under epsilon-greedy, Q-learning learns the optimal edge path but falls more during training. |
| Bootstrapping from terminal states | Target is just r at termination. In Gymnasium, `terminated` means no future value; `truncated` (time limit) still needs a bootstrap. Mixing them biases values. |
| Gamma as "a hyperparameter to tune for speed" | It defines the problem (horizon of about 1 / (1 - gamma) steps). |
| Overestimation from max over noisy estimates | Double Q-learning / Double DQN. |
| Target network updated every step | Then it is not a target network; update periodically or with Polyak averaging. |
| Learning from the replay buffer before it has enough samples | Warm-up period with random actions. |
| Policy gradient with raw returns, no baseline | Works, but variance is huge; use a baseline or advantage, normalize advantages per batch. |
| Judging an algorithm from one seed | RL results vary widely across seeds; report several seeds with intervals (Henderson et al., "Deep Reinforcement Learning That Matters", AAAI 2018). |
| "PPO is simple" | Its performance depends on many implementation details (advantage normalization, value clipping, observation normalization, learning-rate annealing...; Huang et al., "The 37 Implementation Details of Proximal Policy Optimization", ICLR Blog Track 2022). Start from a reference implementation. |
| Reward hacking | The agent optimizes the reward you wrote, not the one you meant; inspect rollouts, not only curves. |

## Practice problem types

1. By hand: compute returns for a reward sequence with gamma = 0.9; one Bellman backup on a 2-3 state MDP.
2. Derive: the Bellman expectation equation from the definition of v_pi; the REINFORCE gradient (log-derivative trick).
3. Implement tabular: value iteration, policy iteration, Q-learning, SARSA on a gridworld or Gymnasium's FrozenLake / CliffWalking. Compare to DP ground truth.
4. Predict before running: "What happens to the learned path if epsilon is 0.3?" Then run it.
5. Implement DQN on CartPole-v1; ablate the target network and the replay buffer; plot several seeds.
6. Implement REINFORCE with and without a baseline; compare variance of gradient estimates.
7. Read a CleanRL single-file PPO; annotate each line with the paper equation it implements.
8. Paper reading drills (with `reading-papers`): what problem does Double DQN fix, and which line of the algorithm changes?

## Worked examples (verified)

Value iteration and Q-learning on a 5-state corridor must agree; this is the first test of any tabular implementation (and a pattern for testing deep RL code: check against a solvable small case).

```python
import numpy as np

# Corridor: states 0..4, state 4 is the terminal goal. Actions: 0 = left, 1 = right.
# Reward -1 per step; deterministic moves; walls clamp. Optimal policy: always right.
N_STATES, GOAL, ACTIONS, GAMMA = 5, 4, (0, 1), 0.9

def step(s, a):
    s2 = max(0, s - 1) if a == 0 else min(GOAL, s + 1)
    return s2, -1.0, s2 == GOAL

def value_iteration(tol=1e-10):
    V = np.zeros(N_STATES)
    while True:
        delta = 0.0
        for s in range(GOAL):  # terminal state keeps V = 0
            q = [r + (0.0 if done else GAMMA * V[s2]) for s2, r, done in (step(s, a) for a in ACTIONS)]
            delta, V[s] = max(delta, abs(max(q) - V[s])), max(q)
        if delta < tol:
            return V

def q_learning(episodes=2000, alpha=0.1, eps=0.1, seed=0):
    rng = np.random.default_rng(seed)
    Q = np.zeros((N_STATES, len(ACTIONS)))
    for _ in range(episodes):
        s, done = int(rng.integers(0, GOAL)), False
        while not done:
            greedy = int(rng.choice(np.flatnonzero(Q[s] == Q[s].max())))  # random tie-break
            a = int(rng.integers(len(ACTIONS))) if rng.random() < eps else greedy
            s2, r, done = step(s, a)
            target = r if done else r + GAMMA * Q[s2].max()  # max over next actions: off-policy
            Q[s, a] += alpha * (target - Q[s, a])
            s = s2
    return Q

V, Q = value_iteration(), q_learning()
expected = [-(1 - GAMMA ** (GOAL - s)) / (1 - GAMMA) for s in range(N_STATES)]  # geometric sum of -1s
assert np.allclose(V, expected)
assert np.allclose(Q[:GOAL].max(axis=1), V[:GOAL], atol=0.05)
assert (Q[:GOAL].argmax(axis=1) == 1).all()
print("V* =", np.round(V, 3), "matches Q-learning; greedy policy = always right")
```

REINFORCE with a baseline on a 3-armed bandit (one-step episodes), the smallest policy-gradient program that shows the log-derivative trick:

```python
import numpy as np

rng = np.random.default_rng(0)
true_means = np.array([0.2, 0.5, 0.8])
theta, alpha, baseline = np.zeros(3), 0.1, 0.0

def softmax(z):
    e = np.exp(z - z.max())
    return e / e.sum()

for t in range(3000):
    pi = softmax(theta)
    a = rng.choice(3, p=pi)
    r = rng.normal(true_means[a], 1.0)
    baseline += 0.01 * (r - baseline)          # running mean reward: lowers variance, adds no bias
    grad_log_pi = -pi
    grad_log_pi[a] += 1.0                       # grad of log softmax(theta)[a] = onehot(a) - pi
    theta += alpha * (r - baseline) * grad_log_pi

pi = softmax(theta)
assert pi.argmax() == 2 and pi[2] > 0.8
print("final policy", np.round(pi, 3))
```

## Resources (in path order)

| Stage | Resource |
|---|---|
| Math for ML | Deisenroth, Faisal and Ong, *Mathematics for Machine Learning* (Cambridge, 2020; free PDF) |
| ML basics | Andrew Ng's Machine Learning Specialization (Coursera) or Stanford CS229 notes; Bishop, *Pattern Recognition and Machine Learning* (2006) |
| Deep learning | Goodfellow, Bengio and Courville, *Deep Learning* (MIT Press, 2016; free online); Bishop and Bishop, *Deep Learning: Foundations and Concepts* (Springer, 2024); PyTorch tutorials |
| RL core text | Sutton and Barto, *Reinforcement Learning: An Introduction* (2nd ed., MIT Press, 2018; free at incompleteideas.net) - chapters 1-6, then 9-11, 13 |
| RL lectures | David Silver's UCL RL course (2015); Berkeley CS285 Deep RL (Sergey Levine) |
| Deep RL practice | OpenAI Spinning Up (docs + key papers list); Hugging Face Deep RL Course; CleanRL single-file implementations (Huang et al., JMLR 2022) |
| Environments | Gymnasium (Farama Foundation): `env.step` returns `obs, reward, terminated, truncated, info` |

Key papers (read with `reading-papers` after the matching textbook chapter):

| Paper | Where |
|---|---|
| Watkins and Dayan, Q-learning | *Machine Learning* 8, 1992 |
| Williams, REINFORCE | *Machine Learning* 8, 1992 |
| Mnih et al., Playing Atari with Deep RL | arXiv:1312.5602 (2013) |
| Mnih et al., Human-level control through deep RL (DQN) | *Nature* 518, 2015 |
| van Hasselt, Guez and Silver, Double DQN | arXiv:1509.06461 (AAAI 2016) |
| Wang et al., Dueling network architectures | arXiv:1511.06581 |
| Schaul et al., Prioritized experience replay | arXiv:1511.05952 |
| Hessel et al., Rainbow | arXiv:1710.02298 (AAAI 2018) |
| Schulman et al., TRPO | arXiv:1502.05477 |
| Schulman et al., GAE | arXiv:1506.02438 |
| Mnih et al., A3C | arXiv:1602.01783 |
| Schulman et al., PPO | arXiv:1707.06347 |
| Lillicrap et al., DDPG | arXiv:1509.02971 |
| Fujimoto et al., TD3 | arXiv:1802.09477 |
| Haarnoja et al., SAC | arXiv:1801.01290 |
| Henderson et al., Deep RL that matters | arXiv:1709.06560 (AAAI 2018) |
