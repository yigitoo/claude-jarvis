#!/usr/bin/env node
// Sample size and duration for a two-variant conversion-rate A/B test.
// Two-sided z-test for two proportions, equal allocation (normal approximation).
//
// Usage:
//   node sample-size.mjs --baseline 0.10 --mde 0.10 [--relative] [--alpha 0.05] [--power 0.8] [--daily 1200] [--variants 2]
//   --baseline   control conversion rate (0-1)
//   --mde        minimum detectable effect; absolute (0.01 = +1 point) unless --relative (0.10 = +10%)
//   --daily      eligible users per day across all variants (optional; prints duration)
//   --variants   number of arms incl. control (default 2); alpha is Bonferroni-split across comparisons
//
// No dependencies. Prints per-arm n, total n and, with --daily, days (rounded up to whole weeks).

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (!a.startsWith("--")) return acc;
    const next = arr[i + 1];
    acc.push([a.slice(2), next === undefined || next.startsWith("--") ? true : next]);
    return acc;
  }, []),
);

function fail(msg) { console.error(`error: ${msg}`); process.exit(1); }

const p1 = Number(args.baseline);
const mdeIn = Number(args.mde);
const alpha = args.alpha === undefined ? 0.05 : Number(args.alpha);
const power = args.power === undefined ? 0.8 : Number(args.power);
const variants = args.variants === undefined ? 2 : Number(args.variants);
const daily = args.daily === undefined ? undefined : Number(args.daily);

if (!(p1 > 0 && p1 < 1)) fail("--baseline must be between 0 and 1");
if (!(mdeIn > 0)) fail("--mde must be > 0");
if (!(alpha > 0 && alpha < 1) || !(power > 0 && power < 1)) fail("--alpha and --power must be between 0 and 1");
if (!(Number.isInteger(variants) && variants >= 2)) fail("--variants must be an integer >= 2");

const p2 = args.relative ? p1 * (1 + mdeIn) : p1 + mdeIn;
if (!(p2 > 0 && p2 < 1)) fail(`treatment rate ${p2} out of range`);

// Inverse standard normal CDF (Acklam's algorithm, |error| < 1.2e-9).
function normInv(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425, ph = 1 - pl;
  let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  if (p > ph) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  q = p - 0.5; r = q * q;
  return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
}

const comparisons = variants - 1;
const alphaAdj = alpha / comparisons;
const zA = normInv(1 - alphaAdj / 2);
const zB = normInv(power);
const pBar = (p1 + p2) / 2;
const delta = Math.abs(p2 - p1);

// Pooled-variance formula under H0, unpooled under H1 (Fleiss).
const nPerArm = Math.ceil(
  (zA * Math.sqrt(2 * pBar * (1 - pBar)) + zB * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / delta ** 2,
);
const total = nPerArm * variants;

const pct = (x) => `${(x * 100).toFixed(2)}%`;
console.log(`baseline           ${pct(p1)}`);
console.log(`treatment          ${pct(p2)}  (${args.relative ? "relative" : "absolute"} MDE ${args.relative ? pct(mdeIn) : (mdeIn * 100).toFixed(2) + " pts"})`);
console.log(`alpha / power      ${alpha}${comparisons > 1 ? ` (Bonferroni ${alphaAdj.toFixed(4)} per comparison)` : ""} / ${power}`);
console.log(`n per arm          ${nPerArm.toLocaleString("en-US")}`);
console.log(`n total            ${total.toLocaleString("en-US")}  (${variants} arms)`);
if (daily !== undefined) {
  if (!(daily > 0)) fail("--daily must be > 0");
  const days = Math.ceil(total / daily);
  const weeks = Math.max(1, Math.ceil(days / 7));
  console.log(`days at ${daily}/day   ${days}  -> run ${weeks} full week(s) = ${weeks * 7} days`);
  if (weeks > 6) console.log("warning: longer than ~6 weeks. Test a bigger change, a higher-traffic step, or do not A/B test.");
}
