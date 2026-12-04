// Small statistics helpers. Zero dependencies, deterministic (seeded).

/** mulberry32: a tiny seeded PRNG, good enough for bootstrap resampling. */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

export function quantile(sorted, q) {
  if (!sorted.length) return NaN
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/**
 * Paired bootstrap over cases. `diffs` is one number per case (arm B rate minus arm A rate).
 * Resamples cases with replacement `iters` times; returns {mean, lo, hi, n} (percentile interval).
 */
export function pairedBootstrap(diffs, { iters = 10000, seed = 20261204, level = 0.95 } = {}) {
  const n = diffs.length
  if (n === 0) return { mean: NaN, lo: NaN, hi: NaN, n }
  const r = rng(seed)
  const means = new Array(iters)
  for (let i = 0; i < iters; i++) {
    let s = 0
    for (let j = 0; j < n; j++) s += diffs[Math.floor(r() * n)]
    means[i] = s / n
  }
  means.sort((a, b) => a - b)
  const alpha = (1 - level) / 2
  return { mean: mean(diffs), lo: quantile(means, alpha), hi: quantile(means, 1 - alpha), n }
}

// Two-sided 97.5% t quantiles for small df; beyond 30, 1.96 is close enough.
const T975 = [NaN, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]

/** Paired t interval (95%) over per-case differences. */
export function pairedT(diffs) {
  const n = diffs.length
  if (n < 2) return { mean: mean(diffs), lo: NaN, hi: NaN, n }
  const m = mean(diffs)
  const sd = Math.sqrt(diffs.reduce((a, d) => a + (d - m) ** 2, 0) / (n - 1))
  const t = T975[n - 1] ?? 1.96
  const half = (t * sd) / Math.sqrt(n)
  return { mean: m, lo: m - half, hi: m + half, n }
}

/** Wilson 95% interval for a proportion k/n. */
export function wilson(k, n, z = 1.96) {
  if (n === 0) return { p: NaN, lo: NaN, hi: NaN }
  const p = k / n
  const d = 1 + (z * z) / n
  const c = (p + (z * z) / (2 * n)) / d
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
  return { p, lo: Math.max(0, c - h), hi: Math.min(1, c + h) }
}

export const pct = (x, digits = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(digits)}%` : "n/a")
