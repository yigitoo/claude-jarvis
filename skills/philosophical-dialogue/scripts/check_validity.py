#!/usr/bin/env python3
"""Check whether a propositional argument is valid; print a counterexample if not.

Syntax (SymPy logic): & and, | or, ~ not, >> implies, Equivalent(a, b) iff. Single letters or words as atoms.

Usage:
  python3 check_validity.py "rain >> wet" "wet" --conclusion "rain"      # affirming the consequent: INVALID
  python3 check_validity.py "rain >> wet" "~wet" --conclusion "~rain"    # modus tollens: VALID

Valid means: no assignment makes every premise true and the conclusion false.
Validity is about form only; soundness also needs the premises to be true, which no script can check.
Exit code: 0 valid, 1 invalid, 2 parse error. Requires sympy.
"""
from __future__ import annotations

import argparse
import re
import sys

from sympy import And, Not, Symbol, SympifyError, sympify
from sympy.logic.boolalg import Boolean
from sympy.logic.inference import satisfiable


CONNECTIVES = {"Equivalent", "Implies", "And", "Or", "Not", "Xor", "true", "false"}


def parse(text: str) -> Boolean:
    # Map every other identifier to a plain Symbol so names like E, I, S, N, Q do not hit SymPy constants.
    atoms = {name: Symbol(name) for name in re.findall(r"[A-Za-z_]\w*", text) if name not in CONNECTIVES}
    expr = sympify(text, locals=atoms, evaluate=False)
    if not isinstance(expr, Boolean):
        raise ValueError(f"not a logical formula: {text!r}")
    return expr


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("premises", nargs="+", help="one formula per premise")
    p.add_argument("--conclusion", required=True)
    args = p.parse_args(argv)
    try:
        premises = [parse(t) for t in args.premises]
        conclusion = parse(args.conclusion)
    except (SympifyError, SyntaxError, TypeError, ValueError) as exc:
        print(f"parse error: {exc}")
        return 2
    model = satisfiable(And(*premises, Not(conclusion)))
    if model is False:
        print("VALID: every assignment that makes all premises true makes the conclusion true.")
        return 0
    assignment = ", ".join(f"{k}={'T' if v else 'F'}" for k, v in sorted(model.items(), key=lambda kv: str(kv[0])))
    print(f"INVALID: counterexample with premises true and conclusion false: {assignment}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
