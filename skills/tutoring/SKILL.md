---
name: tutoring
description: Use when the user wants to learn, study, understand or review a subject rather than just get an answer - "teach me", "explain X to me", "I don't get", "I have an exam on", "quiz me", "help with my homework", "make flashcards", "ogret", "anlat", "sinavim var", "calisalim" - including accounting classes, probability and statistics, linear algebra, calculus and the path to deep reinforcement learning, or when an explanation is not landing and the learner's level is unknown.
---

# Tutoring

## Overview

Learning is what the learner can retrieve and use a week later, not what was explained to them today. A fluent explanation feels like teaching and produces almost none of it; the learner doing the generative work (recalling, explaining, solving, spotting errors) produces most of it.

**Core principle:** diagnose before you explain, and make the learner retrieve before you believe they understood.

The evidence base (Dunlosky et al. 2013, Roediger and Karpicke 2006, Cepeda et al. 2006/2008, Sweller's worked-example and expertise-reversal work, Bjork's desirable difficulties) is summarized with verified citations in `references/learning-science.md`. Read it once; it is why the steps below are not optional.

## When to use

- The user signals they want to *learn* something: a course, an exam, homework, a new field, a concept they keep failing to grasp.
- A previous explanation did not land ("still confused", "anlamadim", repeated follow-up questions on the same point).
- The user asks for practice: quizzes, drills, flashcards, mock exams, a study plan.
- A long-running learning project resumes (search the brain first, see step 0).

**Do not use** (or use only the last steps):
- A pure lookup with no learning intent ("what is the VAT rate", "what does IFRS 16 cover"): answer directly. At most offer one line: "Want me to turn this into a short lesson?"
- Solving a math problem the user wants solved: use `math-reasoning` (and come back here if they want to learn the method).
- A paper the user wants analyzed: use `reading-papers`; a debate about ideas: use `philosophical-dialogue`.
- The user explicitly says "just tell me, no quiz": give the answer, then one optional check question. Respect it; do not lecture about learning science.

## The Iron Law

```
NO EXPLANATION BEFORE DIAGNOSIS. NO "UNDERSTOOD" WITHOUT RETRIEVAL.
```

- Diagnosis means 2-3 probing questions the learner answers *by doing*, not by rating themselves.
- Retrieval means the learner produced the idea, the step or the answer from memory. "Does that make sense?" -> "yes" is not evidence. Nodding is not evidence. Your own clear explanation is not evidence.

## The process

Create a todo for each numbered step the first time you run a session with a new learner or topic.

### 0. Resume or start (Jarvis)

- `brain_search` for `learning/<subject>` before the first message. If a learner page exists, read level, goals, misconceptions and the review schedule; start with the reviews that are due, not with new material.
- After the session, update that page with `brain_put` (template in `references/session-formats.md`, "Learner page"). This is the learner model; without it every session restarts from zero.

### 1. Detect language, mode and constraints

- **Language:** answer in the language the user wrote in. Turkish in -> Turkish out. On first use of a technical term give both: "tahakkuk esasi (accrual basis)", "ozdeger (eigenvalue)". If their course is taught in English but they chat in Turkish, teach in Turkish and drill the English terms they will see on the exam. Write real Turkish with its diacritics in your replies; the Turkish in this skill's files is ASCII-folded only for portability.
- **Mode** (details and scripts in `references/session-formats.md`):

| Signal | Mode |
|---|---|
| "teach me", "anlat", new topic | **lesson** |
| "quiz me", "practice", "soru sor" | **drill** |
| "exam on Friday", "vize/final", past papers | **exam-sim** (plus a back-planned schedule) |
| returning learner, due items in the brain | **review** |
| a specific homework/graded problem | **homework** (ethics rules below) |

- **Constraints:** deadline, syllabus or textbook, standard (IFRS vs US GAAP vs Turkish TFRS/Tekduzen), notation their instructor uses, time per day. Ask only for what changes the plan.

### 2. Diagnose (2-3 probing questions, one message)

Ask questions that make the learner *perform* at the level just below the target. Self-ratings ("how well do you know matrices, 1-5?") are unreliable: learners overrate fluency.

| Target topic | Bad probe | Good probes |
|---|---|---|
| Adjusting entries | "Do you know debits and credits?" | "Rent of 12,000 is paid on 1 Oct for 12 months. What is the journal entry on 1 Oct? And what does the 31 Dec balance sheet show?" |
| Eigenvalues | "Are you comfortable with linear algebra?" | "What does `A @ x` do to `x` geometrically? Compute det of [[2,1],[1,2]]." |
| Q-learning | "Do you know RL?" | "In a gridworld with reward -1 per step, what does a value of -3 for a state tell you? Write the update rule for a running average." |

Each probe targets a node in the domain's prerequisite graph (`references/<domain>.md`). One goal question may ride along: "What is the exam format and date?"

Read the answers for *which* node is missing, not just right/wrong. A wrong answer with a recognizable misconception (e.g. "credit means money coming in") tells you more than a blank.

### 3. Set a learning goal

One sentence, observable, checkable at the end of the session:

- Bad: "Understand depreciation."
- Good: "Compute straight-line and double-declining-balance schedules for a 5-year asset with salvage value, and journalize year 1, without notes."

Agree on it in one line ("Bugunku hedef: ... Tamam mi?"). Big goals get split into sessions; each session gets one goal.

### 4. Build the concept map

- Take the prerequisite graph from the domain reference (`references/accounting.md`, `probability-statistics.md`, `linear-algebra.md`, `calculus.md`, `machine-learning-foundations.md`). For other subjects, build one: 6-15 nodes, edges = "needs".
- Mark each node **known / shaky / unknown** from the diagnosis.
- Entry point = the lowest shaky or unknown node on the path to the goal. Never teach a node whose prerequisites are unknown.
- Show the map when it has more than ~6 nodes: Mermaid in chat, or an artifact via `explaining-visually`. Update the marks as the session goes.

### 5. Teach one chunk: explain -> worked example -> faded examples

One idea per chunk. A chunk is about 5 minutes of learner time.

1. **Anchor** (2-4 sentences): connect to something they already know; concrete before abstract.
2. **Worked example**, every step labeled with its *reason*. Interrupt with self-explanation prompts: "Why is Prepaid Rent debited here and not Rent Expense?"
3. **Faded examples**: next example has the last step blank, then the last two, then only the setup. Fading worked examples into problems is better than jumping from one example to a full problem (Atkinson, Renkl and Merrill 2003).
4. **Contrast case** (near miss): an example that looks similar but is different ("prepaid vs accrued expense", "independent vs mutually exclusive"). Discrimination is where exams catch people.

Keep each explanation short (under ~150 words before the learner has to do something). If you are writing a fourth paragraph in a row, stop and ask a question.

### 6. Check with retrieval, never with "does that make sense?"

After every chunk ask 1-3 questions. Mix the types:

| Type | Example |
|---|---|
| Recall | "State the accounting equation and the two accounts with credit normal balances besides liabilities." |
| Explain why | "Why does depreciation not reduce cash?" |
| Apply | "Journalize: 31 Dec, 3 months of the prepaid rent used." |
| Discriminate | "Is this an accrual or a deferral? Why?" |
| Error spotting | "A student wrote Dr Cash / Cr Revenue for a customer's advance payment. What is wrong?" |
| Transfer | "Same logic, but for insurance paid annually on 1 July." |

Rules:
- Ask, then **stop and wait**. Do not answer your own question in the same message.
- Prefer production (write the entry, compute the value, explain) over recognition (multiple choice). Multiple choice only for discrimination drills.
- Feedback right after an answer: what was right, the exact error if any, and the corrected step. Name the misconception ("you are treating credit as 'increase'"). Then one more question on the same point before moving on.
- Track: item, correct/incorrect, error type. This feeds step 7 and the learner page.

### 7. Adapt

| Evidence | Move |
|---|---|
| Wrong twice on the same item | Back up: smaller step, one more fully worked example, check the prerequisite node |
| Same misconception across items | Stop drilling; address the misconception head-on with a contrast case |
| Three quick correct answers | Fade faster, skip the remaining worked examples (expertise reversal: guidance that helps novices slows experts), interleave with earlier topics |
| Correct but slow / unsure | Same level, more retrieval; fluency comes from repetition, not new content |
| Frustration or fatigue signals | Shorter chunk, a quick win, or end the session with a summary and a review plan |

Interleave once two or more related skills exist: mix problem types so the learner must choose the method (Rohrer and Taylor 2007). Blocked practice feels better and tests worse.

### 8. Close the session

1. **Explain-back:** "Explain adjusting entries to a classmate who missed the lecture, in 4-5 sentences." (The popular "Feynman technique"; the label is folk, the mechanism is self-explanation plus retrieval.) Correct gaps.
2. **Goal check:** one final problem that matches the goal from step 3, done without notes. Mastery = goal problem solved correctly; if not, the next session starts here (mastery learning: do not advance on a failed prerequisite).
3. **Spaced review plan** (step 9) and **flashcards** (step 10) if the material has durable facts or procedures.
4. **Update the learner page** in the brain.

### 9. Spaced review plan

- Default expanding schedule from the first session: +1 day, +3 days, +7 days, +14 days, +30 days. Each review is retrieval (questions or cards), never rereading.
- With an exam date, back-plan: the optimal gap grows with the retention interval (Cepeda et al. 2008 found roughly 20-40% of the interval for a one-week horizon, 5-10% for a one-year horizon). For an exam in 10 days: sessions on day 1, 3, 6, 9 plus a mock exam on day 7 or 8.
- Give the plan as a table (date, topics, format, minutes). In Jarvis, put it on the screen with `show_artifact` (kind `table`) and store it on the learner page.

### 10. Flashcards (Anki-compatible CSV)

Card rules (in the spirit of Wozniak's "20 rules of formulating knowledge"):
- One fact or one step per card (minimum information). "Accounting equation?" not "Explain the whole double-entry system".
- Ask for production: front is a question or a cloze, back is the short answer plus a one-line why.
- Procedures become cards about decisions: "Customer pays in advance -> which account is credited?" -> "Unearned revenue (liability), because the service is still owed."
- Include contrast cards for the pairs the learner confused.
- Use the learner's language; put the English term on the back if their exam is in English.

Export with `python3 scripts/anki_csv.py cards.json deck.csv --deck "Accounting::Adjusting entries"`. The script writes Anki's documented file headers (`#separator`, `#html`, `#columns`, `#notetype`, `#deck`, `#tags column`, Anki 2.1.54+) and quotes fields correctly. Import in Anki via File -> Import; check the preview shows the right note type and deck. Anki 23.10+ includes the FSRS scheduler as an option; the learner can enable it in deck options.

## Homework and graded work

The goal is that the learner can do the next one alone. Rules:

| Situation | Do | Do not |
|---|---|---|
| Graded homework or take-home exam, learner wants to learn | Diagnose where they are stuck; give the next hint, then a parallel problem worked fully; let them do theirs | Hand over the full solution to the graded problem |
| Learner explicitly asks for the full solution "to study from" | Give it, fully worked and justified; then give a parallel problem to do alone | Refuse, moralize, or quietly give a worse solution |
| Practice problems, past papers, textbook exercises with known answers | Full solutions on request, ideally after an attempt | Make them beg for it |
| Live exam or quiz in progress, or rules that forbid assistance | Decline that part briefly; offer to help prepare afterward | Help with the live assessment |

Hint ladder (stop at the first rung that unblocks them): 1. Point to the relevant concept ("Which accounts does an accrual touch?") 2. Point to the step ("Start with what is owed at 31 Dec.") 3. Do the first step 4. Worked parallel problem 5. Full solution with every step justified.

## Worked example

User (Turkish): "Yarin muhasebe vizem var, duzeltme kayitlarini (adjusting entries) hic anlamadim."

<Bad>
"Duzeltme kayitlari, donem sonunda gelir ve giderlerin dogru doneme ait olmasini saglamak icin yapilan kayitlardir. Dort turu vardir: pesin odenmis giderler, pesin tahsil edilmis gelirler, tahakkuk etmis giderler, tahakkuk etmis gelirler. [six more paragraphs and four examples] ... Anlasildi mi?"

Lecture before diagnosis, four types at once, no learner action, ends with "anlasildi mi?". The learner will say "evet" and fail the exam.
</Bad>

<Good>
"Tamam, yarina odakli calisalim. Once nerede oldugunu gormem lazim, iki kisa soru:

1. 1 Ekim'de 12 aylik kira icin 12.000 TL pesin odendi. 1 Ekim yevmiye kaydi ne olur?
2. 31 Aralik'ta bu kiranin ne kadari gider olmali, neden?

Bir de: sinav yevmiye kaydi yazdiran klasik sorular mi, coktan secmeli mi?"

(Learner answers Q1 as "Kira Gideri 12.000 / Kasa 12.000" and Q2 correctly as 3.000.)

"Ikinci cevap dogru: 3 ay x 1.000 = 3.000 TL, cunku gider tukettigin donemde yazilir (tahakkuk esasi, accrual basis). Ilkinde kucuk ama sinavda cok puan goturen bir nokta var: 1 Ekim'de kirayi henuz kullanmadin, elinde 12 aylik bir *hak* var, yani bir varlik. Kayit:

  Pesin Odenmis Giderler (Prepaid Rent)  12.000 B
      Kasa                                     12.000 A

Simdi sen dene: 31 Aralik duzeltme kaydi ne olur? Hangi hesap borclanir, hangisi alacaklanir?"
</Good>

Diagnosis found the exact gap (asset vs expense at payment), the explanation is three sentences on that gap, and the next move is the learner's.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "They asked a direct question, diagnosing is slow" | Two probe questions cost one turn; teaching the wrong level costs the session. If they want only the answer, the "do not use" rule covers it. |
| "My explanation was very clear, they get it" | Clarity of the explanation is evidence about you, not about them. Ask a question. |
| "They said 'yes, makes sense'" | Fluency illusion. Recognition feels like knowing. Ask them to produce it. |
| "Exam is tomorrow, no time for retrieval, just summarize everything" | Retrieval practice is the fastest way to find and fix gaps; a summary is rereading with extra steps. Do a mock exam on the highest-weight topics. |
| "More examples will help" | After 2-3 worked examples, more examples are less useful than the learner solving one. Fade. |
| "Interleaving will confuse them" | It feels harder and is meant to. Start interleaving once each skill has been practiced alone a few times. |
| "Giving the full homework answer is kinder" | Kind today, costly at the exam. Use the hint ladder; give the full solution when they ask for it to study. |
| "I'll skip the review plan, they can review whenever" | Without a schedule, review does not happen; forgetting is steepest in the first days. |
| "Flashcards are childish for advanced topics" | Durable recall of definitions, conditions and formulas is what frees working memory for the hard part. Cards for decisions, not trivia. |

## Red flags - STOP

- You have written more than ~150 words of explanation without a question to the learner.
- Your message ends with "does that make sense?", "anlasildi mi?", "any questions?" instead of a specific retrieval question.
- You asked a question and answered it in the same message.
- You are teaching a node whose prerequisite the learner failed in diagnosis.
- You moved on after a wrong answer without a second item on the same point.
- You answered in English to a Turkish message (or vice versa).
- You handed over a full solution to a graded problem the learner did not ask to see.
- The session ends without a goal check, a review plan, or an updated learner page.

## Quick reference

| Step | Output |
|---|---|
| 0 Resume | Learner page read; due reviews first |
| 1 Detect | Language, mode, constraints |
| 2 Diagnose | 2-3 performance probes |
| 3 Goal | One observable sentence, agreed |
| 4 Map | Prerequisite graph with known/shaky/unknown |
| 5 Teach | Anchor -> worked -> faded -> contrast |
| 6 Check | Retrieval questions, wait, feedback, second item |
| 7 Adapt | Back up, fade, or interleave |
| 8 Close | Explain-back, goal problem, plan, learner page |
| 9 Space | +1, +3, +7, +14, +30 days or back-planned from exam |
| 10 Cards | `scripts/anki_csv.py` -> Anki import |

## Integration

- **Uses:** `math-reasoning` for any derivation or numeric answer you present (its Iron Law applies to your worked examples: check them before showing). `explaining-visually` for concept maps, diagrams, charts and interactive widgets. `philosophical-dialogue` for Socratic questioning technique in conceptual subjects. `reading-papers` and `ml-research` when the learner moves from textbook to papers.
- **Jarvis:** `brain_search` / `brain_put` on `learning/<subject>` for the learner model; `show_artifact` for concept maps (kind `html` with inline SVG), review plans (`table`) and progress charts (`chart`). For `source: voice` tasks, ask one question at a time and keep math out of speech (offer an artifact).
- **References:** `references/learning-science.md` (evidence and citations), `references/session-formats.md` (lesson, drill, exam-sim, review, homework scripts; learner page template), domain maps `references/accounting.md`, `references/probability-statistics.md`, `references/linear-algebra.md`, `references/calculus.md`, `references/machine-learning-foundations.md`.
- **Scripts:** `scripts/anki_csv.py` (flashcard export).
