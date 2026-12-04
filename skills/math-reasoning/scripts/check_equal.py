#!/usr/bin/env python3
"""Check whether two expressions are equal: symbolically, then numerically at random points.

Usage:
  python3 check_equal.py "sin(x)**2 + cos(x)**2" "1"
  python3 check_equal.py "(x**3 - 1)/(x - 1)" "x**2 + x + 1" --domain positive
  python3 check_equal.py "Integral(x*exp(x), x)" "(x - 1)*exp(x)" --up-to-constant

Exit code 0 = equal (or equal up to a constant with --up-to-constant), 1 = not equal, 2 = could not decide/parse.
Requires sympy (pip install sympy). Expressions use SymPy syntax (** for powers, exp, log, sqrt, pi, E, I).
A numeric agreement is evidence, not proof; the script says which kind of check succeeded.
"""
from __future__ import annotations

import argparse
import random
import sys

import sympy as sp

SAMPLES = 25
TOLERANCE = 1e-9


def parse(text: str) -> sp.Expr:
    expr = sp.sympify(text, locals={"E": sp.E, "I": sp.I, "pi": sp.pi})
    return expr.doit() if isinstance(expr, sp.Basic) else sp.sympify(expr)


def sample_point(symbols: list[sp.Symbol], domain: str, rng: random.Random) -> dict:
    low = 0.1 if domain == "positive" else -3.0
    return {s: sp.Float(rng.uniform(low, 3.0)) for s in symbols}


def numeric_check(diff: sp.Expr, symbols: list[sp.Symbol], domain: str, up_to_constant: bool) -> tuple[bool, int]:
    rng = random.Random(0)
    values = []
    for _ in range(SAMPLES * 4):
        if len(values) == SAMPLES:
            break
        val = complex(diff.evalf(subs=sample_point(symbols, domain, rng)))
        if val != val or abs(val) == float("inf"):  # NaN or pole: outside the domain, resample
            continue
        values.append(val)
    if not values:
        return False, 0
    ref = values[0] if up_to_constant else 0
    return all(abs(v - ref) <= TOLERANCE * max(1.0, abs(v), abs(ref)) for v in values), len(values)


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("lhs")
    p.add_argument("rhs")
    p.add_argument("--domain", choices=["real", "positive"], default="real", help="sampling domain for free symbols")
    p.add_argument("--up-to-constant", action="store_true", help="accept lhs - rhs = constant (antiderivatives)")
    args = p.parse_args(argv)
    try:
        lhs, rhs = parse(args.lhs), parse(args.rhs)
    except (sp.SympifyError, SyntaxError, TypeError) as exc:
        print(f"parse error: {exc}")
        return 2
    diff = sp.simplify(lhs - rhs)
    symbols = sorted(diff.free_symbols, key=lambda s: s.name)
    if diff == 0 or (args.up_to_constant and not diff.free_symbols):
        print(f"EQUAL (symbolic): simplify(lhs - rhs) = {diff}")
        return 0
    ok, n = numeric_check(diff, symbols, args.domain, args.up_to_constant)
    if n == 0:
        print("UNDECIDED: no valid sample points (check the domain)")
        return 2
    if ok:
        print(f"EQUAL (numeric, {n} random points; symbolic simplify left {diff}) - evidence, not proof")
        return 0
    print(f"NOT EQUAL: simplify(lhs - rhs) = {diff}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
