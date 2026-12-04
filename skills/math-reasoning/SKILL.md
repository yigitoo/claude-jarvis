---
name: math-reasoning
description: Use when solving, checking, deriving or explaining any mathematical result - equations, integrals, limits, series, proofs, probability, linear algebra, optimization, statistics, ML math such as gradients or Bellman equations - or when a numeric answer will be shown to a user, a learner, a report or code; also when the user says "solve", "prove", "derive", "show that", "is this right", "check my answer", "coz", "ispatla", "turet".
---

# Math Reasoning

## Overview

Mathematical answers fail silently: a dropped sign, an extraneous root or a misapplied rule produces something that looks exactly like a right answer. Fluency is not correctness, for you or for the user.

**Core principle:** every step has a stated reason, and every final answer survives a check that does not reuse the derivation's risky steps.

## When to use

- Any problem whose answer is a number, expression, set, proof or yes/no claim about math.
- Worked examples inside `tutoring` sessions, numbers inside `data-analysis` or `ml-research`, formulas inside code (loss functions, update rules, financial formulas).
- Checking someone else's derivation (homework, a paper's equation, an AI-generated answer).
- Teaching a method: run this skill for correctness, and `tutoring` for pedagogy.

**Do not use** for arithmetic in passing that has no consequence (that 3 x 4 = 12), or for pure notation questions ("what does nabla mean") - answer those directly.

## The Iron Law

```
NO FINAL ANSWER WITHOUT AN INDEPENDENT CHECK
```

- Independent = a different route from the derivation: substitute back into the *original* problem, differentiate an antiderivative, evaluate numerically, simulate, test special and limiting cases, solve by a second method.
- Re-reading your own steps is not a check. Re-running the same algebra in SymPy is a weak check; use it plus a substitution or numeric test.
- If a check is impossible (pure proof with no computable content), say what you did instead: checked the hypotheses are all used, tested small cases, verified each step against definitions.
- If the check fails, the answer is wrong until you find the error. Do not present it with a caveat.

## The process

Create a todo per step for any multi-step problem.

### 1. Restate

- Rewrite the problem in your own words and in symbols. Name every variable and its domain (real? integer? positive?).
- Resolve ambiguity explicitly: "I read log as natural log", "I assume independence of the two draws". If an ambiguity changes the answer, ask, or solve both readings.
- Note what form the answer must take (exact vs decimal, proof vs number, units).

### 2. Knowns, unknowns, conditions

| Knowns | Unknown | Conditions / constraints |
|---|---|---|
| sqrt(x + 3) = x - 3, x real | x | sqrt is the nonnegative root -> x - 3 >= 0 and x + 3 >= 0 |

Writing the conditions column first catches most domain errors before they happen.

### 3. Choose a strategy (Polya)

Ask in order, stop at the first that gives a plan:

1. Have I seen this problem or one with the same unknown? Use its method.
2. Can I solve a special case (n = 1, 2, 3; a symmetric case; a smaller dimension) and see the pattern?
3. Can I draw it? (Geometry, probability trees, function graphs, state diagrams.)
4. Can I work backwards from what the answer must satisfy?
5. Is there an invariant, symmetry, or a quantity that only moves one way?
6. Can I generalize (sometimes the general problem is easier) or add an auxiliary element (a line, a variable, an indicator random variable)?
7. Can I transform it (substitution, change of basis, complement event, contrapositive)?

For proofs, pick the technique with the table in `references/proof-techniques.md`. Say the strategy in one line before executing it.

### 4. Derive with every step justified

Format each step as transformation + reason:

```text
sqrt(x + 3) = x - 3
x + 3 = (x - 3)^2              square both sides (may ADD solutions: check later)
x^2 - 7x + 6 = 0               expand, collect
(x - 1)(x - 6) = 0             factor
x = 1 or x = 6                 zero-product property
```

Rules:
- One transformation per line. Flag every step that can add solutions (squaring, multiplying by an expression) or lose them (dividing by an expression that may be zero, taking a square root without plus/minus, cancelling).
- Name theorems with their hypotheses: "by the mean value theorem (f continuous on [a, b], differentiable on (a, b))".
- Keep exact forms (fractions, radicals, pi) until the end.

### 5. Check independently (the Iron Law)

Pick from `references/verification-recipes.md` (tested Python snippets for each type):

| Answer type | Independent check |
|---|---|
| Solution of an equation | Substitute into the original equation |
| Antiderivative / ODE | Differentiate / substitute into the ODE |
| Definite integral, limit, sum | Numerical evaluation; small-n table |
| Identity | Random numeric points (`python3 scripts/check_equal.py "lhs" "rhs"`) |
| Probability | Enumeration for small cases, Monte Carlo |
| Optimization | Second-order condition + brute-force grid |
| Matrix result | Multiply back |
| Proof | Small cases, every hypothesis used, counterexample hunt for the converse |

Run the code; do not imagine its output. If Python is unavailable, do the check by hand with a different method and say so.

### 6. Sanity checks (all that apply, 30 seconds each)

- **Units / dimensions:** both sides have the same units; arguments of exp, log, sin are dimensionless.
- **Limits and special cases:** n = 0, 1; x -> 0, x -> infinity; a parameter -> 0 recovers the known simpler result.
- **Sign and size:** probabilities in [0, 1]; variances >= 0; lengths positive; an order-of-magnitude estimate agrees.
- **Symmetry:** if the problem is symmetric in a and b, so is the answer.
- **Monotonicity:** increasing an input in the problem moves the answer the right way.
- **Degrees of freedom:** the answer has as many free constants as it should (one + C per indefinite integral, two for a second-order ODE).

### 7. Present

- Lead with the answer, then the derivation, then "Check:" with what was verified and how.
- Exact form first, decimal approximation second: "x = 6", "P = 91/1000 (0.091)".
- State assumptions and the domain the result holds on.
- Output conventions per surface in the LaTeX section below.

### 8. Look back

One or two lines: what was the key idea, does the method generalize, is there a faster route? When teaching, ask the learner this question instead of answering it (`tutoring`).

## Worked example

User: "Solve sqrt(x + 3) = x - 3."

<Bad>
"Squaring both sides: x + 3 = x^2 - 6x + 9, so x^2 - 7x + 6 = 0, giving **x = 1 or x = 6**."

Squaring added a solution and nobody checked. x = 1 gives sqrt(4) = 2 on the left and -2 on the right.
</Bad>

<Good>
"**x = 6.**

Conditions: the square root is nonnegative, so x - 3 >= 0, i.e. x >= 3.
Squaring (may add solutions): x + 3 = x^2 - 6x + 9 -> x^2 - 7x + 6 = 0 -> (x - 1)(x - 6) = 0 -> x in {1, 6}.
x = 1 violates x >= 3 (extraneous).

Check in the original equation: x = 6: sqrt(9) = 3 and 6 - 3 = 3. x = 1: sqrt(4) = 2 but 1 - 3 = -2, rejected. SymPy `solve(Eq(sqrt(x+3), x-3))` independently returns [6]."
</Good>

## LaTeX and output conventions

| Surface | Write math as |
|---|---|
| Chat in a terminal (Claude Code CLI) | Plain text with clear notation: `x^2`, `sqrt(x)`, `integral from 0 to 1 of x^2 dx = 1/3`, `d/dx`, `sum_{k=1}^n`. LaTeX source is not rendered there. |
| Markdown files for GitHub | `$...$` inline and `$$...$$` display (GitHub renders math in Markdown). |
| Jarvis `show_artifact` kind `markdown` | Not rendered as math (the app renders GFM and sanitizes it). Use plain-text math, or switch to kind `html` with MathML pre-rendered by `node ../explaining-visually/scripts/tex2mathml.mjs` (see `explaining-visually`). |
| Papers, notes, LaTeX documents | Standard LaTeX; `align` for multi-line derivations with `&=` alignment and `\text{reason}` annotations. |
| Voice (Jarvis `source: voice`) | Say the result in words ("x equals six"); put the derivation in an artifact. |

LaTeX style rules:
- `\sin`, `\log`, `\exp`, `\max`, `\arg\max` (upright operators); `\operatorname{clip}` for custom ones.
- `\mathbb{R}`, `\mathbb{E}`, `\mathbb{P}` for reals, expectation, probability; `\mid` for "given": `P(A \mid B)`.
- Vectors bold (`\mathbf{x}`), matrices bold capitals (`\mathbf{A}`), transpose `^\top`.
- `\,dx` before differentials; `\left( \right)` only when sizes need it.
- Number only equations you refer to.
- Validate LaTeX before publishing: `tex2mathml.mjs` exits non-zero on a parse error.

## Common errors

| Error | Example | Guard |
|---|---|---|
| Extraneous roots from squaring | sqrt(x + 3) = x - 3 -> "x = 1" | Substitute into the original |
| Dividing by something that can be zero | x^2 = x -> "x = 1" (lost x = 0) | Factor instead: x(x - 1) = 0 |
| sqrt(x^2) = x | Fails for x < 0 | sqrt(x^2) = abs(x) |
| Log rules outside the domain | log(xy) = log x + log y for x, y < 0 | State x, y > 0; use log abs |
| (a + b)^2 = a^2 + b^2 | | Expand; test a = b = 1 |
| Missing chain-rule factor | d/dx sin(3x) = cos(3x) | Differentiate inner function explicitly |
| Lost constant / wrong bounds in substitution | | Change bounds with u; check by differentiating |
| Sign error in a long expansion | | Evaluate both forms at a random point |
| Off-by-one in sums and induction | sum_{k=0}^n vs sum_{k=1}^n | Check n = 0, 1, 2 explicitly |
| Necessary treated as sufficient | f'(c) = 0 -> extremum | Second-order test or sign chart |
| Converse assumed | "If P then Q" used as "if Q then P" | Write the direction each time |
| Swapping limits/sums/integrals without justification | | Name the theorem (dominated convergence, Fubini) or avoid |
| Independence assumed | P(A and B) = P(A)P(B) | State it or compute the joint |
| Degrees vs radians | sin(30) in code | Radians in all code |
| Floating-point equality | 0.1 + 0.2 == 0.3 | Exact arithmetic or tolerances |
| Arctan branch | arctan(y/x) for x < 0 | Use atan2 |
| Matrix order | (AB)^T = A^T B^T | (AB)^T = B^T A^T |

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The algebra is straightforward, no need to check" | Straightforward algebra is where sign errors live. A substitution takes 20 seconds. |
| "SymPy gave this answer, so it is right" | SymPy assumes complex symbols by default, may drop conditions, and solves what you typed, not what was meant. Check the result in the original problem. |
| "I checked by re-reading" | You will re-read what you meant, not what you wrote. Use a different route. |
| "A numeric check at one point is enough" | One point can coincide; use several random points, and remember it is evidence, not proof. |
| "The user only wants the number" | Give the number first. The check still happens; mention it in one line. |
| "It is a proof, there is nothing to compute" | Test small cases, check every hypothesis is used, hunt for a counterexample to each lemma. |
| "The check failed but the method is right, probably a typo in the check" | Then find the typo. Until both agree, you have no answer. |
| "Tests for n = 1..20 pass, so the formula holds" | n^2 + n + 41 is prime for n = 0..39. Pattern evidence motivates a proof; it is not one. |

## Red flags - STOP

- You are about to state a final answer and cannot name the independent check you ran.
- You squared, multiplied by an expression, or divided by an expression and did not flag it.
- A step's reason would be "obviously" or "clearly".
- You wrote code output in the answer without running the code.
- The answer has the wrong units, a probability outside [0, 1], or a negative variance, and you are about to explain it away.
- You present only a decimal when an exact form exists, or only an exact form when the user needs a number.
- In a proof, a hypothesis was never used.

## Quick reference

| Step | Do |
|---|---|
| 1 Restate | Symbols, domains, assumptions, answer form |
| 2 Table | Knowns / unknown / conditions |
| 3 Strategy | Polya questions; proof technique table |
| 4 Derive | One step per line + reason; flag add/lose-solution steps |
| 5 Check | Different route; run the code |
| 6 Sanity | Units, limits, special cases, sign, symmetry |
| 7 Present | Answer first, exact + decimal, assumptions, "Check:" |
| 8 Look back | Key idea, generalization |

## Integration

- **Called by:** `tutoring` (every worked example and every graded learner answer), `data-analysis`, `ml-research`, `reading-papers` (checking a paper's derivation).
- **Hands off to:** `tutoring` when the user wants to learn the method; `explaining-visually` for graphs, geometric pictures and rendered equations (MathML in HTML artifacts).
- **References:** `references/proof-techniques.md` (direct, contrapositive, contradiction, induction, construction, pigeonhole, cases, invariants, epsilon-delta), `references/verification-recipes.md` (tested SymPy/NumPy checks by problem type).
- **Scripts:** `python3 scripts/check_equal.py "lhs" "rhs" [--domain positive] [--up-to-constant]` (symbolic + random-point equality; exit 0 equal, 1 not equal, 2 undecided).

---
Strategy questions adapted from Polya, *How to Solve It* (1945). Iron Law format adapted from obra/superpowers `verification-before-completion` (MIT).
