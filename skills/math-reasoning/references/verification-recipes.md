# Verification recipes

Part of the `math-reasoning` skill. Independent checks by problem type. Every snippet here runs as-is with Python 3 + `sympy` + `numpy` (+ `scipy` where noted); they were executed when this file was written. Copy, change the problem, keep the assertion.

Setup if missing: `python3 -m venv .venv && .venv/bin/pip install sympy numpy scipy`.

**Independence rule:** the check must not reuse the derivation's risky step. Re-running the same algebra in SymPy is a weaker check than substituting the answer back, evaluating numerically, or solving by a different method.

| Problem type | Strongest cheap check |
|---|---|
| Equation / system | Substitute the solution into the original (not a transformed) equation |
| Antiderivative | Differentiate it |
| Definite integral | Numerical quadrature |
| ODE solution | Substitute into the ODE and initial conditions |
| Identity | Symbolic difference, then random numeric points |
| Limit | Evaluate at points approaching the limit; series expansion |
| Sum / closed form | Compare for n = 1..20; then induction proof |
| Optimization | Second-order condition + brute-force grid |
| Linear algebra | Multiply back (A x = b, A V = V Lambda, Q^T Q = I) |
| Probability | Monte Carlo simulation, exact enumeration for small cases |
| Inequality | Random sampling for counterexamples, then a proof |
| Physics / applied | Units and dimensions, limiting cases |

## Equations: substitute into the original

Squaring, multiplying by expressions, and taking logs can add or remove solutions. Check every candidate in the original equation.

```python
import sympy as sp

x = sp.symbols("x", real=True)
original = sp.Eq(sp.sqrt(x + 3), x - 3)
candidates = sp.solve(sp.expand((x - 3) ** 2) - (x + 3), x)  # after squaring: x^2 - 7x + 6 = 0
valid = [c for c in candidates if sp.simplify(original.lhs.subs(x, c) - original.rhs.subs(x, c)) == 0]
assert sorted(candidates) == [1, 6] and valid == [6]  # x = 1 is extraneous: sqrt(4) = 2 but 1 - 3 = -2
assert sp.solve(original, x) == [6]                   # independent route agrees
print("solutions:", valid)
```

## Calculus: differentiate antiderivatives, integrate numerically

```python
import math

import sympy as sp
from scipy.integrate import quad

x = sp.symbols("x")
F = sp.integrate(x**2 * sp.exp(-x), x)
assert sp.simplify(sp.diff(F, x) - x**2 * sp.exp(-x)) == 0  # antiderivative check

exact = sp.integrate(x**2 * sp.exp(-x), (x, 0, sp.oo))      # = 2 (Gamma(3))
numeric, err = quad(lambda t: t**2 * math.exp(-t), 0, float("inf"))
assert exact == 2 and abs(numeric - 2) < 1e-8

limit = sp.limit((1 - sp.cos(x)) / x**2, x, 0)
approach = [float(((1 - sp.cos(h)) / h**2)) for h in (1e-1, 1e-2, 1e-3)]
assert limit == sp.Rational(1, 2) and all(abs(a - 0.5) < 1e-2 for a in approach)
print("calculus OK:", exact, limit)
```

Numeric limits: stop around h = 1e-4 to 1e-5 for expressions with cancellation; smaller h loses digits to floating-point error and can make a correct limit look wrong.

## ODEs: substitute the solution back

```python
import sympy as sp

t = sp.symbols("t")
y = sp.Function("y")
ode = sp.Eq(y(t).diff(t, 2) + 4 * y(t), 0)
sol = sp.dsolve(ode, y(t), ics={y(0): 1, y(t).diff(t).subs(t, 0): 0})
assert sol.rhs == sp.cos(2 * t)
ok, _ = sp.checkodesol(ode, sol)  # independent substitution check
assert ok and sol.rhs.subs(t, 0) == 1 and sp.diff(sol.rhs, t).subs(t, 0) == 0
print("ODE OK:", sol)
```

## Identities: symbolic, then numeric at random points

`simplify` returning something nonzero does not prove inequality; random evaluation can. Use `../scripts/check_equal.py` from the command line, or:

```python
import random
import sympy as sp

x, y = sp.symbols("x y", positive=True)
lhs, rhs = sp.log(x * y), sp.log(x) + sp.log(y)
diff = sp.expand_log(lhs - rhs, force=False)
rng = random.Random(1)
worst = max(abs(float((lhs - rhs).subs({x: rng.uniform(0.1, 5), y: rng.uniform(0.1, 5)}))) for _ in range(50))
assert diff == 0 and worst < 1e-12  # holds for positive x, y; fails for negatives (domain matters)
print("identity OK on the stated domain")
```

## Sums and closed forms: check many n, then prove

```python
import sympy as sp

n, k = sp.symbols("n k", integer=True, positive=True)
closed = (n * (n + 1) / 2) ** 2
assert all(sum(j**3 for j in range(1, m + 1)) == closed.subs(n, m) for m in range(1, 30))
assert sp.simplify(sp.summation(k**3, (k, 1, n)) - closed) == 0
# Induction step check: closed(n+1) - closed(n) must equal (n+1)^3
assert sp.expand(closed.subs(n, n + 1) - closed - (n + 1) ** 3) == 0
print("sum of cubes = (n(n+1)/2)^2 checked")
```

Checking n = 1..29 is evidence, not proof (counterexamples can appear late; see the Polya conjecture). The induction-step identity plus the base case is the proof.

## Optimization: second-order test and brute force

```python
import numpy as np
import sympy as sp

x, y = sp.symbols("x y", real=True)
f = (x - 1) ** 2 + 2 * (y + 2) ** 2 + x * y
crit = sp.solve([sp.diff(f, v) for v in (x, y)], [x, y], dict=True)
H = sp.hessian(f, (x, y))
assert len(crit) == 1 and H.is_positive_definite  # convex quadratic: unique global minimum
xs, ys = float(crit[0][x]), float(crit[0][y])
g = sp.lambdify((x, y), f, "numpy")
X, Y = np.meshgrid(np.linspace(-5, 5, 801), np.linspace(-5, 5, 801))
i = np.unravel_index(np.argmin(g(X, Y)), X.shape)
assert abs(X[i] - xs) < 0.02 and abs(Y[i] - ys) < 0.02  # grid agrees with calculus
print("minimum at", crit[0], "value", sp.nsimplify(f.subs(crit[0])))
```

## Linear algebra: multiply back

```python
import numpy as np

rng = np.random.default_rng(0)
A = rng.normal(size=(4, 4))
b = rng.normal(size=4)
x = np.linalg.solve(A, b)
assert np.allclose(A @ x, b)

S = A + A.T                                  # symmetric
w, V = np.linalg.eigh(S)
assert np.allclose(S @ V, V @ np.diag(w)) and np.allclose(V.T @ V, np.eye(4))

U, s, Vt = np.linalg.svd(A)
assert np.allclose(U @ np.diag(s) @ Vt, A) and np.all(s[:-1] >= s[1:])
print("linear algebra OK; cond(A) =", round(np.linalg.cond(A), 2))
```

Report the condition number when it is large (above ~1e8 in double precision, answers lose most digits).

## Probability: enumerate small cases, simulate the rest

```python
import itertools
from fractions import Fraction
import numpy as np

# P(sum of two dice = 7): exact enumeration
outcomes = list(itertools.product(range(1, 7), repeat=2))
p_exact = Fraction(sum(a + b == 7 for a, b in outcomes), len(outcomes))
assert p_exact == Fraction(1, 6)

# P(at least one six in 4 rolls) = 1 - (5/6)^4: simulation agrees within ~3 standard errors
rng = np.random.default_rng(42)
n = 200_000
sim = np.mean((rng.integers(1, 7, size=(n, 4)) == 6).any(axis=1))
exact = 1 - (5 / 6) ** 4
se = np.sqrt(exact * (1 - exact) / n)
assert abs(sim - exact) < 3 * se
print(f"exact {exact:.4f}, simulated {sim:.4f} (+/- {se:.4f})")
```

## Inequalities: hunt for counterexamples before proving

```python
import numpy as np

rng = np.random.default_rng(7)
a, b = rng.uniform(0, 100, size=(2, 100_000))
assert np.all((a + b) / 2 >= np.sqrt(a * b) - 1e-12)  # AM-GM on random positives: no counterexample
c = rng.uniform(-100, 100, size=100_000)
print("x^2 >= x fails for some x:", bool(np.any(c**2 < c)))  # True: counterexample in (0, 1)
```

Sampling cannot prove an inequality; it finds counterexamples cheaply and tells you whether a proof attempt is worth it.

## Units and dimensions

```python
from sympy.physics.units import meter, second, kilogram, newton, joule, convert_to

force = 3 * kilogram * 2 * meter / second**2
work = force * 5 * meter
assert convert_to(force, newton) == 6 * newton
assert convert_to(work, joule) == 30 * joule
print("units OK:", convert_to(work, joule))
```

For pure-math answers, the analogue is homogeneity: if x and y have the same units, an expression like x^2 + y is suspicious.

## Floating point

- Use `sympy.Rational` or `fractions.Fraction` for exact arithmetic in checks; `0.1 + 0.2 == 0.3` is False.
- Compare floats with a tolerance relative to magnitude.
- Report exact forms (sqrt(2)/2, pi/6) and a decimal approximation, not only the decimal.
