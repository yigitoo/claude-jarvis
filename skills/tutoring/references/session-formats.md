# Session formats

Part of the `tutoring` skill. Five formats, each with a turn-by-turn script, plus the learner page template. A session is 20-50 minutes of learner time; in chat that is roughly 8-25 turns. Every format ends with the close in SKILL.md step 8.

## 1. Lesson (new material)

Use when: a new topic or a node marked unknown on the concept map.

| Turn | Tutor does | Learner does |
|---|---|---|
| 1 | Diagnose: 2-3 performance probes + one constraint question | Answers |
| 2 | Name the gap found, state the session goal, show the mini concept map (3-8 nodes) | Agrees or adjusts |
| 3 | Chunk 1: anchor (2-4 sentences) + worked example with reasons + one self-explanation prompt | Explains a step |
| 4 | Feedback + faded example (last step blank) | Completes it |
| 5 | Retrieval question (apply) + discrimination question | Answers |
| 6.. | Chunk 2, 3 ... same pattern; interleave a chunk-1 item into each later check | ... |
| end | Explain-back, goal problem, review plan, cards | Does them |

Lesson rules:
- Max 3 new chunks per session. More than that and the first one is gone by tomorrow.
- Every chunk's check includes one item from an earlier chunk (cheap interleaving).
- Put a contrast case in the chunk where confusion is predictable (domain references list the classic pitfalls).

## 2. Drill (practice for fluency)

Use when: the learner has met the material and needs speed and accuracy, or asks "quiz me / soru sor".

Script:
1. Agree scope: topics, number of items (10-20), feedback style (after each item, default; or at the end for exam realism).
2. One item per turn, production format (write the entry, compute, explain). Mixed types and topics after the first 3 items.
3. After each answer: correct/incorrect, the exact error, the fix, and (if wrong) a parallel item immediately.
4. Every 5 items: a one-line scoreboard ("7/10; both misses were deferral vs accrual").
5. End: error summary by type, cards for every missed item, next review date.

Item generation rules:
- Vary surface features (numbers, company, wording) while keeping the deep structure; learners memorize surfaces.
- Include "trap" items from the domain's pitfalls list at a rate of about 1 in 4.
- Difficulty ladder: start at about 70-80% expected success; raise when 3 in a row are right, lower after 2 misses.
- Verify every numeric answer before you grade (the `math-reasoning` core rule). Grading a correct learner answer as wrong is the worst tutoring error.

## 3. Exam simulation (exam-sim)

Use when: an exam is coming. Ask for the format (written problems, multiple choice, oral, open book), length, topics and weights, past papers if any.

Back-planned schedule (example: exam in 10 days, 60 minutes/day):

| Day | Session |
|---|---|
| 1 | Diagnostic mini-exam (all topics, 30 min) -> topic heat map |
| 2 | Lesson on the weakest high-weight topic |
| 3 | Drill: topics from day 1-2, interleaved; review day-1 misses |
| 4 | Lesson on the next weakest topic |
| 5 | Drill, interleaved across everything so far |
| 6 | Review: cards + errors log |
| 7 | Full mock exam under exam conditions (time limit, no notes) |
| 8 | Error review of the mock: re-do every missed item, cards for each |
| 9 | Short mixed drill on the residual weak spots; light, no new material |
| 10 | Exam. Optional 10-minute warm-up with 3 easy items |

Mock exam rules:
- Match the real format and time. No feedback during the mock.
- Grade with a rubric, show partial credit the way their instructor would (ask how their instructor grades).
- Output: score, per-topic table, the 3 errors that cost the most points, and a plan for them.
- In Jarvis, show the per-topic table as a `show_artifact` table or chart.

Night-before rule: no new topics. Retrieval of the high-weight items, then sleep.

## 4. Review (spaced)

Use when: the learner page has items due, or the learner returns after a gap.

1. Read the learner page (brain). List what is due.
2. Cold retrieval first: 5-10 questions on due items, no hints, before any re-explanation.
3. Items answered right: push to the next interval. Items wrong: short re-teach (one worked example), then retry the item later in the same session, and reset its interval to +1 day.
4. Add 1-2 items from older material (keeps the long tail alive).
5. Update the schedule on the learner page.

## 5. Homework help

Use when: the user brings a specific assigned problem.

1. Ask what the problem asks and what they tried. Ask whether it is graded and whether they want hints or a full solution to study from. One message.
2. Find the stuck point: usually a missing concept, a misread question, or a procedural slip.
3. Hint ladder (SKILL.md): concept -> step -> first step -> parallel worked problem -> full solution.
4. When the learner reaches an answer, ask them to check it (units, totals balance, special case). Do not just say "correct".
5. Close with one transfer question so the next homework goes alone.

If the user asks for the full solution to study from, give it completely and correctly, every step justified, then offer a parallel problem. If the context shows a live, proctored or explicitly no-assistance assessment, decline that part in one sentence and offer to help prepare afterward.

## Learner page template (brain: `learning/<subject>`)

```markdown
# Learning: <subject>

- Language: tr (exam terms in en)
- Goal: <course / exam / project>, deadline <YYYY-MM-DD>
- Standard / notation: <e.g. IFRS + Tekduzen hesap plani; column vectors; Sutton and Barto notation>
- Updated: <YYYY-MM-DD>

## Concept map status
| Node | Status | Evidence |
|---|---|---|
| Accounting equation | known | 3/3 drill items, 2025-11-02 |
| Adjusting entries: deferrals | shaky | confuses prepaid vs expense at payment |

## Misconceptions seen
- "Credit = increase" (seen 2x, last 2025-11-02) -> contrast: credit increases liabilities/equity/revenue, decreases assets/expenses

## Review schedule
| Due | Items | Format |
|---|---|---|
| 2025-11-03 | deferral entries x4 | drill |
| 2025-11-06 | depreciation SL vs DDB | drill + 2 cards |

## Session log
- 2025-11-02 lesson: deferrals. Goal met: no (missed year-end adjustment). Next: start there.
```

Keep it short; this page is read at the start of every session.

## Choosing a format quickly

| The learner says / the page shows | Format |
|---|---|
| New topic, nothing on the page | Lesson |
| "Quiz me", met the material already | Drill |
| An exam date within 3 weeks | Exam-sim plan, sessions are lessons/drills/mocks from it |
| Due items on the page | Review first, then the planned format |
| A specific assigned problem | Homework |
| "Just explain X quickly" | Short answer + one check question; offer a lesson |
