# Proof techniques

Part of the `math-reasoning` skill. For each technique: when it fits, the template, one classic example written the way a proof should be written, and the mistakes that break it. When teaching proofs, use the `tutoring` flow: give the template, have the learner fill one in, then fade.

## Choosing a technique

| The statement looks like | Try first | Then |
|---|---|---|
| "If P then Q", P gives you something concrete to work with | Direct | Contrapositive |
| "If P then Q", not-Q is easier to use than P | Contrapositive | Contradiction |
| "X is impossible / irrational / infinite / does not exist" | Contradiction | Counting, invariant |
| "For all n >= n0, P(n)" | Induction (weak or strong) | Direct with a closed form |
| "There exists x with P(x)" | Construction (exhibit x) | Nonconstructive: pigeonhole, intermediate value theorem, counting |
| "Among many objects, two share a property" | Pigeonhole | Averaging |
| "P if and only if Q" | Prove both directions separately | Chain of equivalences (each step must be reversible) |
| "Exactly one x" / "unique" | Existence, then assume two and show they are equal | |
| "For all x, P(x)" is false | One counterexample | |
| A process can or cannot reach a state | Invariant or monovariant | |
| Two counts are equal | Double counting or bijection | |
| Limits, continuity | epsilon-delta (or epsilon-N) template | Known limit laws |

## Writing conventions (every technique)

1. State what you will prove and how: "We prove the contrapositive: if n is odd, then n^2 is odd."
2. Introduce every variable with its type: "Let n be an integer."
3. One logical step per sentence; name the fact used ("by the definition of even", "by the induction hypothesis").
4. Mark the end: "This completes the proof." or a box. In LaTeX, `\qed` or `\blacksquare`.
5. Never use what you are proving. Read the final proof once looking only for that.

## Direct proof

Template: assume P; chain definitions and known results; arrive at Q.

Example. *If a and b are odd integers, then a + b is even.*
Let a and b be odd. By definition a = 2k + 1 and b = 2m + 1 for some integers k, m. Then a + b = 2k + 2m + 2 = 2(k + m + 1). Since k + m + 1 is an integer, a + b is even.

Mistakes: using the same letter for both witnesses (a = 2k + 1, b = 2k + 1 proves only the case a = b); proving a single numeric example.

## Contrapositive

"If P then Q" is logically equivalent to "if not-Q then not-P". The converse ("if Q then P") is not equivalent.

Example. *For an integer n, if n^2 is even then n is even.*
We prove the contrapositive: if n is odd then n^2 is odd. Let n = 2k + 1. Then n^2 = 4k^2 + 4k + 1 = 2(2k^2 + 2k) + 1, which is odd.

Mistakes: proving the converse by accident; negating "for all" or "and" incorrectly (not (A and B) = (not A) or (not B)).

## Contradiction

Template: assume the statement is false; derive something impossible (a contradiction with a hypothesis, a known fact, or the assumption itself).

Example. *sqrt(2) is irrational.*
Suppose sqrt(2) = p/q with integers p, q, q != 0, and the fraction in lowest terms. Then p^2 = 2q^2, so p^2 is even, so p is even (previous example). Write p = 2r. Then 4r^2 = 2q^2, so q^2 = 2r^2 and q is even. Both p and q are even, contradicting lowest terms. Hence sqrt(2) is irrational.

Example. *There are infinitely many primes* (Euclid, *Elements* IX.20).
Suppose p1, ..., pk are all the primes. Let N = p1 p2 ... pk + 1. N > 1, so N has a prime factor p. p is some pi, so p divides p1 ... pk and p divides N, hence p divides their difference, 1. Impossible.
Note: N itself need not be prime (2 x 3 x 5 x 7 x 11 x 13 + 1 = 30031 = 59 x 509). A common misstatement claims it is.

Mistakes: the "contradiction" is just the direct proof wrapped in "suppose not" (rewrite it as direct); the negation of the statement is wrong; the contradiction derived depends on an extra unjustified assumption.

## Mathematical induction

Weak induction template: (1) Base case P(n0). (2) Inductive step: for arbitrary k >= n0, assume P(k) (induction hypothesis) and prove P(k + 1). Conclude P(n) for all n >= n0.
Strong induction: assume P(n0), ..., P(k) all hold, prove P(k + 1). Use when the step needs more than the previous case (e.g. every integer >= 2 is a product of primes).
Structural induction: on recursively defined objects (lists, trees, formulas): prove for base constructors, then for each constructor assuming the parts.

Example. *1 + 3 + 5 + ... + (2n - 1) = n^2 for all n >= 1.*
Base: n = 1: 1 = 1^2. Step: assume 1 + 3 + ... + (2k - 1) = k^2. Then 1 + 3 + ... + (2k - 1) + (2k + 1) = k^2 + 2k + 1 = (k + 1)^2. By induction the formula holds for all n >= 1.

Mistakes:
- Missing or wrong base case (the "all horses are the same color" argument fails because the step from n = 1 to n = 2 is invalid: the two overlapping groups do not overlap).
- Assuming P(k + 1) in the step (circular).
- Step only works for k >= 2 but base checked only at 1: check every base case the step needs.
- Proving P(k) -> P(k + 1) for a specific k instead of an arbitrary one.

## Construction (constructive existence)

Template: exhibit an explicit object and verify it has the property.

Example. *There exist irrational numbers a, b with a^b rational.*
Nonconstructive version: consider sqrt(2)^sqrt(2). If it is rational, take a = b = sqrt(2). If not, take a = sqrt(2)^sqrt(2) and b = sqrt(2): a^b = sqrt(2)^2 = 2. Either way such a, b exist, though we did not say which case holds.
Constructive version: a = sqrt(2), b = log2(9) (irrational, since 2^(p/q) = 9 would force 2^p = 9^q, impossible by parity): a^b = 2^(log2(9)/2) = 3.

Mistakes: exhibiting the object but not verifying the property; verifying with a numeric approximation only.

## Pigeonhole principle

If n + 1 objects go into n boxes, some box has at least 2. Generalized: N objects in k boxes, some box has at least ceil(N/k).

Example. *Among any 5 points in a unit square, two are at distance at most sqrt(2)/2.*
Divide the square into 4 squares of side 1/2 (boxes). Five points, four boxes: two points share a small square. The largest distance within a square of side 1/2 is its diagonal, sqrt(2)/2.

Example. *Any n + 1 integers chosen from {1, ..., 2n} include two consecutive integers.* Boxes: {1,2}, {3,4}, ..., {2n-1, 2n}; n boxes, n + 1 numbers.

The hard part is choosing the boxes. Ask: "what must two objects share for the conclusion to hold?" That shared property is the box.

## Proof by cases (exhaustion)

Template: split into cases that cover everything; prove each.

Example. *n^2 + n is even for every integer n.* Case n even: n = 2k, n^2 + n = 2(2k^2 + k). Case n odd: n = 2k + 1, n^2 + n = (2k + 1)(2k + 2) = 2(2k + 1)(k + 1). (Or directly: n(n + 1) is a product of consecutive integers.)

Mistakes: cases that do not cover everything (forgot zero, negative numbers, equality).

## Counterexample

To disprove "for all x, P(x)", one x with not-P(x) suffices. Make it as simple as possible and verify it explicitly.

Example. *"n^2 + n + 41 is prime for every natural n"* is false: n = 40 gives 40^2 + 40 + 41 = 1681 = 41^2. (n = 41 also fails.) The formula gives primes for n = 0..39, which is why sampling alone is not proof.

## Double counting and bijections

Count one set in two ways; the counts are equal.

Example. *Sum over k of C(n, k) = 2^n.* Count subsets of an n-element set: by size (sum of C(n, k)) or by deciding in/out for each element (2^n).

Bijection: to show |A| = |B|, give a map A -> B and its inverse.

## Invariants and monovariants

An invariant is unchanged by every allowed move; if start and target differ in the invariant, the target is unreachable. A monovariant moves in one direction (and is bounded), so a process terminates.

Example. *A chessboard with two opposite corners removed cannot be tiled by dominoes.* Each domino covers one black and one white square (invariant: black covered = white covered). The removed corners have the same color, leaving 32 of one color and 30 of the other.

## epsilon-delta template

Claim: lim_{x -> a} f(x) = L. Template: "Let epsilon > 0. Choose delta = [expression in epsilon]. Then for 0 < |x - a| < delta, |f(x) - L| <= ... < epsilon." Work backwards on scratch paper to find delta; present forwards.

Example. *lim_{x -> 2} (3x + 1) = 7.* Let epsilon > 0, choose delta = epsilon/3. If 0 < |x - 2| < delta then |3x + 1 - 7| = 3|x - 2| < 3 delta = epsilon.
For nonlinear f, first restrict delta <= 1 to bound the other factor, then take delta = min(1, ...).

## If and only if, uniqueness

- Iff: two separate proofs, (=>) and (<=), labeled. A chain of equivalences is acceptable only if every step is genuinely reversible (squaring, multiplying by a possibly-zero quantity are not).
- Uniqueness: show existence; then suppose x and y both satisfy the property and prove x = y.

## Reading a proof (checklist)

- [ ] Is every variable introduced with its type and quantifier?
- [ ] Is the claimed technique actually what is done (no circularity)?
- [ ] Does each step follow from definitions, hypotheses, earlier steps, or a named theorem?
- [ ] Are all cases covered? Are edge cases (0, 1, empty set, equality) handled?
- [ ] For induction: base case(s) cover everything the step needs?
- [ ] Is every hypothesis used? (If not, either the theorem is stronger than stated or a step is wrong.)

## Further reading

- Polya, *How to Solve It* (Princeton University Press, 1945).
- Velleman, *How to Prove It: A Structured Approach* (Cambridge University Press, 3rd ed. 2019).
- Hammack, *Book of Proof* (free online, 3rd ed.).
