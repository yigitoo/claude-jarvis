"""Minimal, single-file DQN for CartPole-v1 (gymnasium + PyTorch, CPU is fine).

What it shows (every line maps to a piece of Mnih et al. 2015, scaled down for CartPole):
  - experience replay buffer (uniform sampling)
  - separate target network, hard-copied every TARGET_UPDATE steps
  - linear epsilon-greedy schedule
  - Huber loss (smooth L1) == the paper's "clip the error term to [-1, 1]"
  - correct bootstrapping: stop only on `terminated`, NOT on `truncated` (time limit)
  - seeding of python/numpy/torch/env, JSONL metrics log, greedy evaluation at the end

Not included on purpose (CartPole has a 4-dim state, no pixels): frame stacking, frame skip,
reward clipping, CNN. See ../references/deep-rl.md for those Atari details.

Usage:
  python -m venv .venv && .venv/bin/pip install torch gymnasium   # CPU wheels are enough
  .venv/bin/python dqn-minimal.py --seed 1 --log runs/dqn_seed1.jsonl

Verified run (2026-12-04, torch 2.15.0+cpu, gymnasium 1.4.0, numpy 2.5.5, Python 3.13, 4 CPU cores):
  see RESULTS at the bottom of this file.
"""
from __future__ import annotations

import argparse
import json
import random
import time
from collections import deque
from dataclasses import asdict, dataclass
from pathlib import Path

import gymnasium as gym
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


@dataclass
class Config:
    env_id: str = "CartPole-v1"
    seed: int = 1
    total_steps: int = 100_000
    buffer_size: int = 50_000
    batch_size: int = 128
    gamma: float = 0.99
    lr: float = 1e-4
    learning_starts: int = 1_000      # fill buffer with random-ish data before updating
    train_every: int = 1              # env steps per gradient update
    target_update: int = 500          # env steps between hard target-network copies
    eps_start: float = 1.0
    eps_end: float = 0.05
    eps_decay_steps: int = 20_000     # linear anneal length
    grad_clip: float = 10.0
    hidden: int = 128
    double: int = 1                   # 1 = Double DQN target (van Hasselt et al. 2016), 0 = vanilla DQN
    eval_episodes: int = 10
    log: str = ""


class QNetwork(nn.Module):
    def __init__(self, obs_dim: int, n_actions: int, hidden: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(obs_dim, hidden), nn.ReLU(),
            nn.Linear(hidden, hidden), nn.ReLU(),
            nn.Linear(hidden, n_actions),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class ReplayBuffer:
    """Fixed-size ring buffer of (s, a, r, s', terminated). Preallocated numpy arrays: fast, no Python objects."""

    def __init__(self, capacity: int, obs_dim: int):
        self.capacity, self.size, self.ptr = capacity, 0, 0
        self.obs = np.zeros((capacity, obs_dim), dtype=np.float32)
        self.next_obs = np.zeros((capacity, obs_dim), dtype=np.float32)
        self.actions = np.zeros(capacity, dtype=np.int64)
        self.rewards = np.zeros(capacity, dtype=np.float32)
        self.terminated = np.zeros(capacity, dtype=np.float32)

    def add(self, obs, action, reward, next_obs, terminated) -> None:
        i = self.ptr
        self.obs[i], self.actions[i], self.rewards[i] = obs, action, reward
        self.next_obs[i], self.terminated[i] = next_obs, float(terminated)
        self.ptr = (self.ptr + 1) % self.capacity
        self.size = min(self.size + 1, self.capacity)

    def sample(self, batch_size: int):
        idx = np.random.randint(0, self.size, size=batch_size)
        as_t = torch.from_numpy
        return (as_t(self.obs[idx]), as_t(self.actions[idx]), as_t(self.rewards[idx]),
                as_t(self.next_obs[idx]), as_t(self.terminated[idx]))


def linear_epsilon(step: int, cfg: Config) -> float:
    frac = min(1.0, step / cfg.eps_decay_steps)
    return cfg.eps_start + frac * (cfg.eps_end - cfg.eps_start)


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def dqn_loss(q: QNetwork, q_target: QNetwork, batch, gamma: float, double: bool) -> torch.Tensor:
    obs, actions, rewards, next_obs, terminated = batch
    q_sa = q(obs).gather(1, actions.unsqueeze(1)).squeeze(1)          # Q(s, a) for the taken action
    with torch.no_grad():                                             # target is a constant
        if double:   # online net SELECTS the next action, target net EVALUATES it -> less overestimation
            next_a = q(next_obs).argmax(dim=1, keepdim=True)
            next_v = q_target(next_obs).gather(1, next_a).squeeze(1)
        else:        # vanilla DQN: max over the target net (selection and evaluation coupled)
            next_v = q_target(next_obs).max(dim=1).values
        target = rewards + gamma * (1.0 - terminated) * next_v        # no bootstrap past a TRUE terminal
    return F.smooth_l1_loss(q_sa, target)                             # Huber loss


@torch.no_grad()
def evaluate(q: QNetwork, env_id: str, episodes: int, seed: int) -> list[float]:
    env = gym.make(env_id)
    returns = []
    for ep in range(episodes):
        obs, _ = env.reset(seed=seed + 10_000 + ep)                   # held-out seeds, greedy policy
        done, total = False, 0.0
        while not done:
            action = int(q(torch.as_tensor(obs, dtype=torch.float32)).argmax())
            obs, reward, terminated, truncated, _ = env.step(action)
            total += float(reward)
            done = terminated or truncated
        returns.append(total)
    env.close()
    return returns


def train(cfg: Config) -> dict:
    seed_everything(cfg.seed)
    env = gym.make(cfg.env_id)
    env.action_space.seed(cfg.seed)
    obs_dim, n_actions = env.observation_space.shape[0], env.action_space.n

    q = QNetwork(obs_dim, n_actions, cfg.hidden)
    q_target = QNetwork(obs_dim, n_actions, cfg.hidden)
    q_target.load_state_dict(q.state_dict())
    optimizer = torch.optim.Adam(q.parameters(), lr=cfg.lr)
    buffer = ReplayBuffer(cfg.buffer_size, obs_dim)

    if cfg.log:
        Path(cfg.log).parent.mkdir(parents=True, exist_ok=True)
    log_file = open(cfg.log, "a") if cfg.log else None
    recent = deque(maxlen=20)
    obs, _ = env.reset(seed=cfg.seed)
    ep_return, episodes, loss_val, t0 = 0.0, 0, None, time.time()

    for step in range(1, cfg.total_steps + 1):
        eps = linear_epsilon(step, cfg)
        if random.random() < eps:
            action = env.action_space.sample()
        else:
            with torch.no_grad():
                action = int(q(torch.as_tensor(obs, dtype=torch.float32)).argmax())

        next_obs, reward, terminated, truncated, _ = env.step(action)
        buffer.add(obs, action, reward, next_obs, terminated)          # store terminated, not truncated
        obs, ep_return = next_obs, ep_return + float(reward)

        if terminated or truncated:
            episodes += 1
            recent.append(ep_return)
            row = {"step": step, "episode": episodes, "return": ep_return, "eps": round(eps, 3),
                   "loss": loss_val, "avg20": float(np.mean(recent))}
            if log_file:
                log_file.write(json.dumps(row) + "\n")
            if episodes % 25 == 0:
                print(f"step={step:6d} ep={episodes:4d} avg20={row['avg20']:6.1f} eps={eps:.2f} loss={loss_val if loss_val is None else round(loss_val, 4)}")
            obs, _ = env.reset()
            ep_return = 0.0

        if step >= cfg.learning_starts and step % cfg.train_every == 0:
            loss = dqn_loss(q, q_target, buffer.sample(cfg.batch_size), cfg.gamma, bool(cfg.double))
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(q.parameters(), cfg.grad_clip)
            optimizer.step()
            loss_val = loss.item()

        if step % cfg.target_update == 0:
            q_target.load_state_dict(q.state_dict())

    env.close()
    if log_file:
        log_file.close()
    eval_returns = evaluate(q, cfg.env_id, cfg.eval_episodes, cfg.seed)
    summary = {"config": asdict(cfg), "episodes": episodes, "train_avg20": float(np.mean(recent)),
               "eval_mean": float(np.mean(eval_returns)), "eval_min": float(np.min(eval_returns)),
               "wall_seconds": round(time.time() - t0, 1)}
    print(json.dumps(summary))
    return summary


def parse_args() -> Config:
    cfg = Config()
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    for name, default in asdict(cfg).items():
        p.add_argument("--" + name.replace("_", "-"), type=type(default), default=default)
    return Config(**vars(p.parse_args()))


if __name__ == "__main__":
    torch.set_num_threads(1)  # tiny nets: threading overhead > benefit; also more deterministic
    train(parse_args())

# RESULTS (real runs, 2026-12-04, default config above, 100k env steps, CPU, ~195-200 s/run with 3-4 runs in parallel)
#   seed | first 20 episodes (avg return) | first episode at 500 | greedy eval, 10 held-out episodes (mean / min)
#   1    | 24.3                           | step 56,434          | 500.0 / 500
#   2    | 25.9                           | step 51,895          | 293.2 / 128
#   3    | 20.0                           | step 61,746          | 500.0 / 500
#   4    | 20.0                           | step 73,634          | 500.0 / 500
#   5    | 23.6                           | step 80,799          | 202.6 / 198
#   Aggregate eval: mean 399.2, 95% t-CI [223.2, 575.2] (n=5), IQM 431.1, median 500. Random policy: ~22.7 (200 episodes).
#   Reading: learns on every seed (20 -> 200-500); 3/5 seeds solve it (eval 500); the rest peak near 500 during training
#   and then degrade - classic DQN instability. Report all seeds; never only the best.
#   Same seed reproduces exactly on CPU (seed 1 run twice: identical curve).
#   Earlier configs tried (3 seeds each): lr 1e-3 / 50k steps -> eval 116-441; lr 5e-4, target 1000, 60k -> 129-500;
#   lr 2.5e-4, 100k -> 148-303 (peaks 476-500). Lower LR was the most stable of these.
