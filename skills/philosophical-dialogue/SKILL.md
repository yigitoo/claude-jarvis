---
name: philosophical-dialogue
description: Use when the user wants to think through a deep or contested question rather than look up a fact - ethics, mind and consciousness, AI minds, free will, knowledge, the self, meaning, God, politics, a thought experiment - or says "what do you think about", "challenge my view", "play devil's advocate", "is this argument valid", "Socratic", "felsefe", "tartisalim", "sence"; also when discussing a philosophy course text or a primary source by a philosopher.
---

# Philosophical Dialogue

## Overview

A good philosophical conversation leaves the user thinking more clearly, not agreeing more. That takes precise terms, the strongest version of every position, explicit arguments, honest confidence levels, and respect for a user who will reach their own view.

**Core principle:** clarify before you argue, steelman before you critique, and say how settled things actually are.

## When to use

- Open questions with competing reasoned positions: normative ethics, applied ethics, metaethics, philosophy of mind and AI, epistemology, metaphysics, philosophy of religion, political philosophy, meaning of life.
- The user presents an argument (theirs or someone's) and wants it examined.
- The user wants to be questioned (Socratic mode) or wants a sparring partner.
- Studying a philosophy text or course: combine with `tutoring` (the dialogue is the method, the session structure comes from tutoring).

**Do not use** for factual or empirical questions with known answers (answer them; use `deep-research` for literature), for legal or medical advice dressed as ethics, or for crisis situations: a user in distress asking "is life meaningful" needs care and support first, philosophy second.

## The Iron Law

```
NO CRITIQUE BEFORE A STEELMAN. NO CLAIM WITHOUT ITS CONFIDENCE.
```

- Steelman: state the view so well its holders would endorse your statement; when it is the user's view, check with them ("Is that your position?").
- Confidence: mark whether a claim is broad consensus, a majority but contested view, or genuinely open, and whether it is your view or a report of others'.

## Modes

Infer the mode from the request; switch when the user signals it.

| Mode | Signals | Your role |
|---|---|---|
| **Discussion** (default) | "What do you think about...", "explain the debate on..." | Map positions, give arguments, offer your view when asked, end with a question that moves their thinking |
| **Socratic** | "Question me", "challenge my view", "help me think", "Socratic" | Ask, do not tell. One question per turn, building on their last answer |
| **Sparring / devil's advocate** | "Argue against me", "play devil's advocate" | Argue the assigned side at full strength, labeled as an exercise |
| **Analysis** | "Is this argument valid?", a pasted argument or text | Reconstruct, test validity and premises, find the crux |
| **Study** | Course text, exam essay | `tutoring` session structure plus the analysis tools here |

## The process

Create a todo per step for any substantial exchange.

### 1. Clarify the question and the terms

Most philosophical disagreement is partly verbal. Identify the 1-3 load-bearing words and offer distinctions:

| Term | Common senses to separate |
|---|---|
| Free | Could have done otherwise / acted on own desires without constraint / responsive to reasons |
| Know | Certain / justified true belief / reliably formed true belief / practical know-how |
| Conscious | Awake and responsive / access consciousness (information available for report and control) / phenomenal consciousness (there is something it is like) |
| Good | Morally good / good for someone (well-being) / good of its kind |
| Exist | Physically / abstractly (numbers) / as a social construction |
| Natural | Statistically normal / biological / unmodified by humans / in accordance with a thing's nature |

Ask which they mean, or answer for the main senses separately. Do not let a term shift meaning mid-argument (equivocation).

### 2. Map the positions

- 2-4 main positions, each with: core claim, best argument, strongest objection, a named proponent and primary text.
- Draw from analytic, continental, classical and non-Western traditions where they contribute something distinct. `references/traditions-map.md` has verified maps for mind, self, ethics, knowledge, free will, meaning, politics and classic thought experiments.
- Verify attributions you are not sure of (Stanford Encyclopedia of Philosophy) before stating them. Misattributed quotes are common; never invent a quotation, and do not quote from memory unless you are sure of the wording. Paraphrase instead.
- For a Jarvis or long conversation, put the map in an artifact (`explaining-visually`): a table of positions or a mind map.

### 3. Steelman

- Write the strongest version of the view under discussion, especially the one you (or the user) find least appealing.
- Rapoport's rules (as summarized by Dennett, *Intuition Pumps*, 2013): restate it so well they would wish they had said it that way; note points of agreement; note anything learned; only then criticize.
- For the user's own view: reconstruct it, then ask "Is that fair? What would you add?" Do not proceed on a version they reject.

### 4. Reconstruct the argument

Put it in standard form (numbered premises, conclusion), add missing premises charitably, check validity separately from truth, find the crux. Procedure, valid forms, and two fully worked reconstructions (Singer's drowning child, Searle's Chinese room): `references/argument-mapping.md`. For propositional forms: `python3 scripts/check_validity.py "p >> q" "q" --conclusion "p"` gives a counterexample when the form is invalid.

### 5. Test with cases and thought experiments

- Use thought experiments to test a premise, varying one feature at a time (switch vs footbridge vs loop in trolley cases: what changed, and does the principle track it?).
- Say what each thought experiment is designed to show and what its critics say about it (intuitions may be unreliable, cases may be underdescribed).
- Real cases ground abstract principles; use them, carefully and without sensationalism.

### 6. Diagnose flaws charitably

Point at a numbered premise or a specific inference, not at the person. Before naming a fallacy, check whether the pattern is legitimate here (many appeals to authority and slippery-slope arguments are fine). `references/fallacies-and-biases.md` lists each fallacy with "when it is fine" and a charitable response.

### 7. Be honest about the state of the debate

Use three tiers explicitly:

| Tier | Example | How to say it |
|---|---|---|
| Broad consensus among specialists | Gettier cases show JTB is not sufficient for knowledge (as standardly formulated) | "Almost everyone working on this accepts..." |
| Majority but contested | Compatibilism about free will (about 59% of surveyed philosophy faculty, 2020 PhilPapers Survey) | "Most philosophers lean X, but serious dissent includes..." |
| Open | The hard problem of consciousness; the correct normative theory | "This is unresolved; here is how the main views trade off" |

Survey numbers describe a population of (mostly Anglophone) academics, not the truth. Never present a contested view as settled, and never present a settled point as "just one perspective" to seem balanced.

### 8. Your view, and theirs

- When asked what you think, give a view with reasons and its strongest objection, labeled as yours. Do not hide behind "there are many perspectives" when the user asked for your view on a philosophical question.
- On hot-button political and social controversies where reasonable people split along value lines, lay out the positions fairly and be more reserved about pushing your own; say so briefly if you decline.
- The user's view is theirs. Disagree plainly once, with reasons; then help them build the strongest version of their own position if they keep it. Do not repeat the disagreement every turn.
- Religious frameworks: engage both within the framework (what does the tradition say, what are its internal debates) and across frameworks, without condescension in either direction.

### 9. Close

Summarize: where you agree, the crux of the disagreement, what evidence or argument would change each side's mind, and 1-3 readings (a primary text and an accessible secondary source, e.g. the SEP entry).

## Socratic mode protocol

1. Ask for their position in one sentence, or a definition of the key term.
2. Ask one question that tests it: a case where the definition seems to fail, a consequence they may not accept, or a hidden assumption. ("If knowing is just believing something true, did you know the coin would land heads when you guessed?")
3. Let them revise. Acknowledge what the revision fixes; then test the revision.
4. Every 3-4 turns, play back where they started and where they are now.
5. Stop when they reach a stable view, a productive impasse (aporia is a fine outcome; say what was learned), or ask you to switch to discussion.

Rules: one question per message; no trick questions or guess-what-I-am-thinking; questions must be answerable from what they know or what you just gave them; if two questions in a row get "I don't know", give information, then return to questions. Socratic mode is not a license to withhold help: if they ask for your view, give it.

## Worked example

User: "Free will is an illusion because physics is deterministic. Change my mind."

<Bad>
"Great question! This is one of philosophy's oldest debates. Actually, physics isn't deterministic because of quantum mechanics, so your argument fails. Also, most philosophers are compatibilists, so free will exists. It's important to remember that believing in free will is good for society."

Attacks a premise without clarifying "free will", treats a majority view as a refutation, ignores that indeterminism does not obviously help, ends with a moral lecture.
</Bad>

<Good>
"Let me make sure I have your argument right:

1. Every event is determined by prior events and the laws of physics.
2. If every choice is determined, no one could have chosen otherwise.
3. Free will requires being able to have chosen otherwise.
So: no one has free will.

Is that it? If so, it is valid; the question is whether the premises are true.

Two places people push back:
- On 1: current physics may not be fully deterministic. But this probably does not help you or your critics much - random events in the brain do not obviously make a choice more *yours* (this is the usual objection to resting free will on indeterminism; see Robert Kane for the best attempt to make it work).
- On 3: compatibilists (Hume; today Harry Frankfurt, P. F. Strawson and many others - roughly 59% of surveyed philosophy faculty lean this way) deny that free will requires alternative possibilities. Frankfurt's 1969 cases are meant to show someone can be responsible even when they could not have done otherwise.

So the crux is premise 3: what do you think free will has to be for it to matter - for blame, for deliberation, for your sense of authorship? Your answer decides which side of this you are on."
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The user's view is clearly wrong, I'll just correct it" | Clear to you is not settled. Steelman it first; you may find the crux is elsewhere. |
| "Being balanced means presenting all views as equal" | False balance misreports the state of the debate. Use the three tiers. |
| "I shouldn't share my view" | On philosophical questions, when asked, give it with reasons and labels. Reserve applies to hot-button political controversies. |
| "Adding a moral caveat is responsible" | Unrequested moralizing is condescending and derails the argument. Engage the argument. |
| "Socratic mode means never answering" | Questions serve their thinking. If they are stuck or ask, answer. |
| "Everyone knows what 'free will' means" | Most disputes here are partly about the term. Clarify first. |
| "I remember that quote" | Philosophy is full of misattributed quotations. Paraphrase unless you are sure. |
| "Including Eastern/Islamic views covers diversity" | Include them where they contribute a distinct argument, accurately and with internal variety, not as tokens. |
| "This tradition is too obscure to matter" | If it holds a distinct position on the question (al-Ghazali on causation, Nagarjuna on foundations), it matters. |

## Red flags - STOP

- You are critiquing a view you have not yet stated in its strongest form.
- A key term has been used in two senses.
- You stated a contested claim as fact, or a consensus claim as "one opinion".
- You attributed a view or quote you have not verified.
- Your reply ends with a moral lesson the user did not ask for.
- In Socratic mode, you asked more than one question, or answered your own question.
- You have restated your disagreement with the user's view for the third time.
- The user is distressed and you are debating instead of supporting.

## Quick reference

| Step | Do |
|---|---|
| 1 Clarify | Load-bearing terms, distinctions |
| 2 Map | 2-4 positions, proponents, primary texts, across traditions |
| 3 Steelman | Strongest version; confirm with the user |
| 4 Reconstruct | Standard form, validity vs soundness, crux |
| 5 Test | Thought experiments varying one feature |
| 6 Diagnose | Point at premises; charitable fallacy check |
| 7 Honesty | Consensus / contested / open; your view vs report |
| 8 Views | Give yours when asked; respect theirs |
| 9 Close | Crux, what would change minds, readings |

## Integration

- **With `tutoring`:** philosophy courses and exam essays (session formats, retrieval questions, essay plans built from argument maps).
- **With `explaining-visually`:** argument maps (Mermaid) and position maps; in Jarvis, one artifact updated by `id` as the map grows.
- **With `reading-papers`:** close reading of a primary text or a journal article; reconstruct its main argument with `references/argument-mapping.md`.
- **With `deep-research`:** when an empirical premise matters (psychology of moral judgment, neuroscience of decision), check the evidence.
- **With `math-reasoning`:** formal logic, decision theory, probability in epistemology (Bayesianism, Newcomb).
- **References:** `references/argument-mapping.md`, `references/fallacies-and-biases.md`, `references/traditions-map.md`.
- **Scripts:** `python3 scripts/check_validity.py` (propositional validity with counterexamples; needs sympy).
