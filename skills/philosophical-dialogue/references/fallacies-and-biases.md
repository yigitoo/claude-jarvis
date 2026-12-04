# Fallacies and biases

Part of the `philosophical-dialogue` skill. A fallacy is a pattern of reasoning that fails to support its conclusion; a bias is a systematic tendency in judgment. Two rules before using this list:

1. **Name the flaw, not the person.** "P2 assumes the only options are A and B" beats "that's a false dilemma" beats "you're committing a fallacy".
2. **Most informal "fallacies" are sometimes good reasoning.** Appeals to authority, slippery-slope arguments and ad hominem considerations can be legitimate. Check the "when it is fine" column before calling one. Calling a fallacy where there is none is itself an error (and concluding a claim is false because an argument for it is fallacious is the fallacy fallacy).

## Formal fallacies (invalid forms)

| Fallacy | Form | Example | Fix |
|---|---|---|---|
| Affirming the consequent | If P then Q; Q; so P | "If it rained, the street is wet. It's wet, so it rained." | Other causes of Q? |
| Denying the antecedent | If P then Q; not P; so not Q | "If you're a doctor you know biology; you're not a doctor, so you don't." | P may be sufficient, not necessary |
| Undistributed middle | All A are C; all B are C; so all A are B | "All cats are mammals; all dogs are mammals; so all cats are dogs." | Shared property is not identity |
| Illicit conversion | All A are B; so all B are A | "All Stoics value virtue, so whoever values virtue is a Stoic." | |
| Quantifier shift | Every x has some y; so some y fits every x | "Everything has a cause, so there is something that causes everything." | Order of "every" and "some" matters |
| Affirming a disjunct | P or Q; P; so not Q | When "or" is inclusive | Check whether "or" excludes |

Check propositional forms mechanically: `python3 scripts/check_validity.py "p >> q" "q" --conclusion "p"` prints a counterexample.

## Informal fallacies

| Fallacy | Pattern | When it is fine | Charitable response |
|---|---|---|---|
| Straw man | Refuting a weaker version of the view | Never; but simplifying for clarity is fine if flagged | Restate the strongest version and ask if it is theirs |
| Ad hominem (abusive) | Attacking the person instead of the argument | When the question is the person's credibility as a witness (testimony, conflicts of interest) | "Set aside who said it; is P2 true?" |
| Tu quoque | "You do it too", so the claim is false | Showing inconsistency is relevant to sincerity, not truth | Separate hypocrisy from correctness |
| Genetic fallacy | Judging a claim by its origin | Origin can be evidence about reliability | Evaluate the content too |
| Appeal to authority | X says so, so it is true | X is an expert on exactly this, and experts broadly agree | Ask what the expert consensus is and why |
| Appeal to popularity | Many believe it, so it is true | Popularity can be weak evidence when believers have independent access to the truth | |
| Appeal to nature | Natural, so good | Never as a deductive step | Ask for the hidden premise "natural implies good" |
| Is-ought gap (Hume, *Treatise* 3.1.1) | Deriving an "ought" from only "is" premises | With an explicit normative premise added | Make the bridging premise explicit |
| Naturalistic fallacy (Moore, *Principia Ethica*, 1903) | Defining "good" as a natural property | Contested: naturalists reject Moore's open-question argument | Distinguish from the is-ought gap; they are often conflated |
| False dilemma | Only two options presented | When the options really are exhaustive | Name a third option |
| Begging the question | Premise assumes the conclusion | Never as support; fine as a statement of position | "P1 already says C; what would convince someone who doubts C?" |
| Equivocation | A key word shifts meaning between premises | | Fix one meaning; see if both premises still hold |
| Slippery slope | A leads inevitably to Z | When each step's probability is argued for | Ask for the mechanism at each step |
| Composition / division | Parts to whole, or whole to parts | When the property is the kind that transfers (mass) | |
| Hasty generalization | Too small or biased sample | | Ask about sample and selection |
| Post hoc | B after A, so A caused B | Temporal order is necessary evidence for causation, not sufficient | Alternatives: confounders, reverse causation, chance |
| Appeal to ignorance | Not proven false, so true (or vice versa) | Absence of evidence is evidence of absence when we would expect evidence if it were true | Ask how much evidence we would expect |
| No true Scotsman | Redefining a group to exclude counterexamples | | Fix the definition before looking at cases |
| Moving the goalposts | Raising the bar after it is met | Refining a vague claim is fine if acknowledged | Agree on the criterion in advance |
| Motte-and-bailey (Shackel 2005) | Defending a bold claim by retreating to a modest one when challenged | | "Which claim are you defending: the strong or the weak one?" |
| Special pleading | Applying a standard to others but exempting one's own case | Relevant differences can justify exceptions | Ask for the relevant difference |
| Red herring / whataboutism | Changing the subject | | Note it and return to the open premise |
| Loaded question | Question presupposes a contested claim | | Answer the presupposition first |

## Cognitive biases relevant to dialogue

| Bias | What happens | Counter-move in conversation |
|---|---|---|
| Confirmation bias / myside bias | Seeking and weighting evidence that fits the current view | Ask for the strongest evidence against one's own view; steelman first |
| Motivated reasoning | Standards of evidence shift with the desired conclusion | Apply the same test to a mirror-image claim |
| Belief bias | Judging validity by whether the conclusion is believable | Test form with neutral letters (P, Q) |
| Anchoring (Tversky and Kahneman 1974, *Science* 185) | First number or framing dominates | Generate an estimate from scratch before seeing anchors |
| Framing effects (Tversky and Kahneman 1981, *Science* 211) | Equivalent descriptions get different answers | Restate the case in the opposite frame |
| Availability | Vivid cases judged more frequent | Ask for base rates |
| Base-rate neglect | Ignoring prior probabilities | Natural frequencies (see `tutoring/references/probability-statistics.md`) |
| Hindsight bias (Fischhoff 1975) | Outcomes seem predictable after the fact | Ask what was knowable then |
| Overconfidence | Confidence exceeds accuracy | Ask for a credence and what would change it |
| Status quo bias | Preferring the current state because it is current | Reversal test: would you choose the current state if starting fresh? |
| Fundamental attribution error (Ross 1977) | Over-attributing others' behavior to character | Ask for situational explanations |
| Sunk cost (Arkes and Blumer 1985) | Past investment drives future choice | Only future costs and benefits count |
| Intuition from a single vivid case | One thought experiment taken as decisive | Vary the case one feature at a time |

Caveat: effect sizes for many bias findings vary across studies and some popular effects have replicated poorly. Use biases as prompts to check reasoning, not as diagnoses of the person you are talking to. Never say "you are biased"; ask the question the bias suggests.

## Debiasing moves that work in dialogue

- **Consider the opposite:** ask "what are reasons the opposite might be true?" (Lord, Lepper and Preston 1984 found this reduced biased assimilation of evidence).
- **Steelman, then critique** (Rapoport's rules as summarized by Dennett, *Intuition Pumps and Other Tools for Thinking*, 2013): restate the other view so well they wish they had put it that way; list points of agreement; mention anything you learned; only then rebut.
- **Credences:** "How confident are you, 0-100? What evidence would move you 20 points?"
- **Crux-finding:** "If you became convinced P2 is false, would you give up C?" If not, P2 is not the crux.
- **Pre-mortem** for practical decisions: imagine it failed; why?

## Practice drill (for `tutoring` sessions on critical thinking)

Give each item, ask the learner to (a) put it in standard form, (b) say whether the flaw is in the form or in a premise, (c) give the charitable repair. Answers in brackets for the tutor.

1. "Every great scientist was curious. I am curious, so I will be a great scientist." [Undistributed middle / affirming the consequent; repair: curiosity is necessary, not sufficient.]
2. "We can't ban this app: next it will be all social media, then the whole internet." [Slippery slope; ask for the mechanism and probability at each step.]
3. "Dr. X is paid by the industry, so her study is wrong." [Ad hominem as a refutation; but funding is relevant to how carefully to check the methods.]
4. "No one has proven AI systems lack experience, so they have it." [Appeal to ignorance.]
5. "Murder is wrong because it is immoral." [Begging the question.]
6. "A strong economy needs a strong currency; our currency is strong; so our economy is strong." [Affirming the consequent.]
7. "Natural remedies are safer because they are natural." [Appeal to nature; hidden premise "natural implies safe" is false (hemlock).]

Mix items from different fallacies (interleaving) and ask for the repair, not only the label: labeling alone does not transfer.
