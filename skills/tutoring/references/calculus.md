# Domain map: calculus

Part of the `tutoring` skill. Single-variable through multivariable, with the branch ML learners need (gradients, chain rule on compositions, Taylor approximations, optimization). Use `math-reasoning` for every derivation (its sanity checks: limits, special cases, dimensions) and `explaining-visually` for graphs (secant -> tangent, Riemann sums, gradient fields).

## Prerequisite graph

```mermaid
graph TD
  ALG[Algebra, functions, graphs] --> TRIG[Trig, exp, log]
  ALG --> LIM[Limits and continuity]
  TRIG --> LIM
  LIM --> DER[Derivative: definition as a limit]
  DER --> RULES[Rules: product, quotient, chain]
  RULES --> APP[Applications: rates, linear approximation, optimization]
  RULES --> IMP[Implicit differentiation, related rates]
  APP --> MVT[Mean value theorem]
  DER --> INT[Definite integral: Riemann sums]
  INT --> FTC[Fundamental theorem of calculus]
  MVT --> FTC
  FTC --> TECH[Techniques: substitution, parts, partial fractions]
  TECH --> IMPROP[Improper integrals]
  LIM --> SEQ[Sequences and series, convergence tests]
  SEQ --> TAY[Taylor series]
  RULES --> TAY
  RULES --> PART[Partial derivatives, gradient]
  PART --> MCHAIN[Multivariable chain rule, Jacobian]
  PART --> OPT[Multivariable optimization, Hessian, Lagrange multipliers]
  FTC --> MINT[Multiple integrals]
  MCHAIN --> BP[Backpropagation as the chain rule on a graph]
```

Probe first: limits (can they explain why sin(x)/x -> 1 without plugging in?) and the chain rule (differentiate e^(sin(x^2))). ML learners: probe partial derivatives and the chain rule on a composition of three functions.

## Core concepts and the one-sentence version

| Concept | One sentence |
|---|---|
| Limit | The value f(x) gets arbitrarily close to as x approaches a, regardless of f(a). |
| Derivative | The limit of secant slopes: instantaneous rate of change; the best linear approximation near a point. |
| Chain rule | Rates multiply through a composition: (f(g(x)))' = f'(g(x)) g'(x). |
| Critical point | f' = 0 or undefined; a candidate, not a guarantee, for an extremum. |
| Definite integral | The limit of Riemann sums: signed accumulated area. |
| FTC | Differentiation and integration undo each other: integral from a to b of f = F(b) - F(a) when F' = f. |
| Taylor series | Approximate f near a by matching derivatives: f(a) + f'(a)(x - a) + f''(a)(x - a)^2 / 2! + ... |
| Gradient | The vector of partial derivatives; points in the direction of steepest increase. |
| Hessian | Matrix of second partials; its definiteness classifies critical points. |
| Lagrange multipliers | At a constrained optimum, the gradient of f is parallel to the gradient of the constraint. |

## Classic pitfalls

| Pitfall | Contrast case |
|---|---|
| Limit = f(a) always | Removable discontinuity: (x^2 - 1)/(x - 1) at 1; limit 2, function undefined. |
| Forgetting the inner derivative in the chain rule | d/dx sin(3x) = 3 cos(3x), not cos(3x). |
| (fg)' = f'g' | Product rule; test with f = g = x. |
| f'(c) = 0 means max or min | x^3 at 0 is neither. |
| Forgetting + C, or changing variables without changing limits in substitution | Recompute bounds when u = g(x). |
| integral of 1/x = ln x | It is ln abs(x) + C. |
| Treating infinity as a number (infinity - infinity = 0) | Indeterminate forms need algebra or L'Hopital. |
| Terms -> 0 implies the series converges | Harmonic series diverges. |
| Gradient points to the minimum | It points uphill; gradient descent moves along the negative gradient. |
| Units: derivative has the units of f | It has units of f per unit of x. |

## Practice problem types

1. Limits: algebraic, trig, at infinity, L'Hopital; one epsilon-delta proof if the course requires it.
2. Derivatives: rule drills with interleaved rules (the learner must pick the rule).
3. Applications: related rates, optimization word problems, linear approximation error.
4. Curve sketching: increasing/decreasing, concavity, asymptotes.
5. Integrals: interleaved techniques (substitution vs parts vs partial fractions) - interleaving matters most here.
6. Area/volume/accumulation word problems.
7. Series: convergence tests, Taylor polynomials with error bounds.
8. Multivariable: gradients, directional derivatives, classify critical points, Lagrange.
9. ML-flavored: derivative of the sigmoid, gradient of squared loss, backprop by hand on a 2-layer network.

## Worked examples (verified)

- Limit: sin(x)/x -> 1 as x -> 0; (1 + 1/n)^n -> e.
- Chain rule: d/dx e^(sin(x^2)) = e^(sin(x^2)) cos(x^2) 2x.
- Integration by parts: integral of x e^x dx = (x - 1) e^x + C.
- Taylor: e^x = 1 + x + x^2/2 + x^3/6 + O(x^4).
- Sigmoid: s(z) = 1 / (1 + e^-z) has s'(z) = s(z)(1 - s(z)).
- Critical points of f(x, y) = x^2 + x y + y^2 - 3x: gradient zero at (2, -1); Hessian [[2, 1], [1, 2]] positive definite -> minimum, f = -3.
- Lagrange: maximize x y subject to x + y = 10 -> x = y = 5, value 25.

```python
import sympy as sp

x, y, z, n, lam = sp.symbols("x y z n lambda", real=True)
assert sp.limit(sp.sin(x) / x, x, 0) == 1
assert sp.limit((1 + 1 / n) ** n, n, sp.oo) == sp.E

d = sp.diff(sp.exp(sp.sin(x**2)), x)
assert sp.simplify(d - sp.exp(sp.sin(x**2)) * sp.cos(x**2) * 2 * x) == 0

F = sp.integrate(x * sp.exp(x), x)
assert sp.simplify(F - (x - 1) * sp.exp(x)) == 0 and sp.simplify(sp.diff(F, x) - x * sp.exp(x)) == 0

assert sp.series(sp.exp(x), x, 0, 4).removeO() == 1 + x + x**2 / 2 + x**3 / 6

s = 1 / (1 + sp.exp(-z))
assert sp.simplify(sp.diff(s, z) - s * (1 - s)) == 0

f = x**2 + x * y + y**2 - 3 * x
crit = sp.solve([sp.diff(f, x), sp.diff(f, y)], [x, y], dict=True)
H = sp.hessian(f, (x, y))
assert crit == [{x: 2, y: -1}] and H.is_positive_definite and f.subs(crit[0]) == -3

L = x * y - lam * (x + y - 10)
sol = sp.solve([sp.diff(L, v) for v in (x, y, lam)], [x, y, lam], dict=True)
assert sol == [{x: 5, y: 5, lam: 5}] and (x * y).subs(sol[0]) == 25
print("calculus checks OK")
```

## Visuals that teach

- Secant lines converging to the tangent (HTML artifact with a slider for h).
- Riemann sums with adjustable n, left/right/midpoint.
- Taylor polynomials of increasing degree over the function.
- Contour plot with gradient arrows; a gradient-descent path on it.

## Resources

- Stewart, *Calculus* (standard course text; edition per syllabus). OpenStax *Calculus* Volumes 1-3 (free).
- Spivak, *Calculus*: proof-based, for learners who want rigor.
- 3Blue1Brown, *Essence of Calculus* (video series).
- MIT OCW 18.01 and 18.02.
- For ML: Deisenroth, Faisal and Ong, *Mathematics for Machine Learning*, chapter on vector calculus.
