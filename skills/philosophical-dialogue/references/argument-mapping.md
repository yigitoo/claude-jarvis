# Argument mapping

Part of the `philosophical-dialogue` skill. How to turn prose into an explicit argument, test it, and show it. Use it on the user's argument, on a philosopher's, and on your own.

## Vocabulary

| Term | Meaning |
|---|---|
| Claim / conclusion | What the argument tries to establish |
| Premise | A statement offered as a reason |
| Co-premises | Premises that work only together (remove one and the support collapses) |
| Independent reasons | Separate lines of support; each alone gives some support |
| Hidden (missing) premise | Unstated premise needed for the inference |
| Objection | A reason against a premise or against the inference |
| Rebuttal | A reason against an objection |
| Valid (deductive) | Impossible for all premises to be true and the conclusion false. A matter of form. |
| Sound | Valid and all premises true |
| Strong (inductive) | Premises make the conclusion probable |
| Cogent | Strong and all premises true (or well supported) |
| Crux | The premise the disagreement actually turns on |

A valid argument can have a false conclusion (if a premise is false). An invalid argument can have a true conclusion. Attacking a conclusion you dislike by calling the argument "invalid" is a common error; ask instead which premise is false.

## Reconstruction procedure

1. **Find the conclusion.** Indicator words: therefore, so, hence, it follows that, which shows that; in Turkish: dolayisiyla, bu yuzden, demek ki. If unclear, ask "What is this trying to get me to believe?"
2. **List the stated reasons.** Indicators: because, since, given that, for; cunku, -digi icin.
3. **Standard form.** Number the premises, put the conclusion below a line. One claim per premise, no rhetoric.
4. **Add missing premises minimally.** Add the weakest premise that makes the inference valid (or strong). Charity: choose the reading that makes the argument strongest and most plausible to its author; check it with the person if they are present.
5. **Check validity.** Counterexample method: can you describe a situation where all premises are true and the conclusion false? If yes, the form is invalid; repair with a premise or reclassify as inductive. For propositional structure: `python3 scripts/check_validity.py "p >> q" "p" --conclusion "q"`.
6. **Evaluate each premise.** For each: is it true? What is the best support? What is the strongest objection? Mark each as accepted / contested / doubtful.
7. **Find the crux.** The premise that both carries the most weight and is most contested. Disagreements usually live here, not in the logic.
8. **Map it.** Draw the structure (template below) when there are more than 3 premises or any objections.

## Valid forms (and their invalid look-alikes)

| Valid | Form | Invalid look-alike | Form |
|---|---|---|---|
| Modus ponens | If P then Q; P; so Q | Affirming the consequent | If P then Q; Q; so P |
| Modus tollens | If P then Q; not Q; so not P | Denying the antecedent | If P then Q; not P; so not Q |
| Hypothetical syllogism | If P then Q; if Q then R; so if P then R | | |
| Disjunctive syllogism | P or Q; not P; so Q | Affirming a disjunct (inclusive or) | P or Q; P; so not Q |
| Constructive dilemma | P or Q; if P then R; if Q then S; so R or S | False dilemma (a premise problem, not a form problem) | |
| Reductio | Assume P; derive a contradiction; so not P | | |
| Universal instantiation | All F are G; a is F; so a is G | Undistributed middle | All F are G; a is G; so a is F |

Non-deductive forms (evaluate for strength, not validity):
- **Inference to the best explanation:** E is observed; H would explain E better than rivals; so probably H. Test: are there rival hypotheses not considered? Is "better" spelled out (simplicity, scope, fit)?
- **Argument from analogy:** A and B share F1..Fn; A has G; so B probably has G. Test: are the shared features relevant to G? Relevant disanalogies?
- **Inductive generalization:** sample size, representativeness.
- **Argument from authority:** strong only when the authority is expert on this exact question and experts broadly agree.

## Worked example 1: Singer's drowning child (Singer 1972)

Source: Peter Singer, "Famine, Affluence, and Morality", *Philosophy & Public Affairs* 1(3), 1972.

Standard form:

```text
P1. Suffering and death from lack of food, shelter and medical care are bad.
P2. If it is in our power to prevent something bad from happening, without thereby
    sacrificing anything of comparable moral importance, we ought, morally, to do it.
P3. It is in our power to prevent some such suffering and death (by donating)
    without sacrificing anything of comparable moral importance.
-----------------------------------------------------------------------------
C.  We ought, morally, to donate to prevent such suffering and death.
```

Validity: valid (P2 is a conditional whose antecedent P1 + P3 supply; modus ponens).
Soundness: the debate is about P2 (too demanding? does distance or the number of other potential helpers matter?) and P3 (effectiveness of aid; what counts as "comparable moral importance"). The drowning-child case is the intuition pump offered for P2: you should wade into a shallow pond to save a drowning child even at the cost of muddy clothes.
Crux for most readers: P2's demandingness.

## Worked example 2: Searle's Chinese room (Searle 1980)

Source: John Searle, "Minds, Brains, and Programs", *Behavioral and Brain Sciences* 3(3), 1980. Reconstruction in the form Searle later gave (e.g. "Is the Brain's Mind a Computer Program?", *Scientific American*, 1990):

```text
A1. Programs are formal (syntactic).
A2. Minds have mental contents (semantics).
A3. Syntax by itself is neither constitutive of nor sufficient for semantics.
---------------------------------------------------------------------------
C1. Programs are neither constitutive of nor sufficient for minds.
```

The room supports A3: a person following a rulebook manipulates Chinese symbols well enough to fool native speakers while understanding no Chinese. Main replies, each attacking a different point: the systems reply (the whole system understands, not the person: attacks the inference from the person to the system), the robot reply (add sensors and motors: attacks A3 by adding causal grounding), the brain simulator reply, and the other-minds reply. Crux: A3, and whether the intuition about the room generalizes to the whole system.

## Map template (Mermaid)

```mermaid
flowchart TD
  C["C: conclusion"]
  P1["P1: premise"] --> C
  P2["P2: co-premise"] --> C
  P3["P3: independent reason"] --> C
  O1["O1: objection to P2"] -. attacks .-> P2
  R1["R1: rebuttal of O1"] -. attacks .-> O1
  classDef obj stroke-dasharray: 4 3
  class O1 obj
```

Conventions: solid arrows = support, dashed = attack; group co-premises visually (same row) and say so in prose; label every node with its number so discussion can refer to "P2" instead of re-quoting. Render with `explaining-visually` (Mermaid in Markdown, or SVG in an html artifact for Jarvis).

## Testing premises

| Premise type | Test |
|---|---|
| Universal ("all", "never", "any") | One clear counterexample refutes it. Ask: what is the strongest counterexample? |
| Conceptual ("knowledge is justified true belief") | Thought experiments that hold the definition fixed and vary the case (Gettier 1963) |
| Empirical | What evidence supports it; is it a settled finding? Hand off to `deep-research` if it matters |
| Normative principle | Apply it to cases the author did not consider; does it give verdicts they would accept? |
| Conditional ("if X then Y") | Can X hold while Y fails? |

Reflective equilibrium (Rawls, *A Theory of Justice*, 1971): adjust principles and case judgments against each other until they cohere. When a principle and a strong case intuition clash, neither automatically wins; say which you are revising and why.

## Mapping in conversation

- Show the user their own argument in standard form and ask: "Is this what you mean? Which premise would you defend most strongly?"
- When you disagree, point at a numbered premise: "I'd push on P2." Not at the person or the conclusion.
- Keep a running map across a long discussion; update it as premises are added, conceded or refined. In Jarvis, update one artifact by `id`.

## Evidence note

Classroom studies of argument-mapping instruction report gains on critical-thinking tests (e.g. Twardy, C. R., 2004, "Argument maps improve critical thinking", *Teaching Philosophy* 27(2)). Treat the size of the effect as uncertain; the practical benefit in dialogue is that disagreements become locatable.
