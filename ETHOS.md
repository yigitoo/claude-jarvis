# ETHOS

How this repository decides what is true, what ships and what gets cut. It applies to the skills, the hooks, the scripts, the README and every report an agent writes while working here. Each principle is operational: it says what to do and lists the patterns that break it.

The skills hold the agent to the same rules at work time (`verification-before-completion`, the discipline contract in `skills/superskill/references/operating-model.md`). This file holds *us* to them when we change the pack.

## 1. Honest work

No self-certification. A report is a claim until someone re-executes it.

- "Tests pass" means the test command ran in this session and its output is quoted or linked.
- A reviewer reads the diff, not the implementer's summary of the diff.
- A skill is "working" only when an eval shows it changes behavior (see 3). Until then it is a design intent, and the README says so.
- A reader that timed out, refused or returned nothing is missing coverage, not a clean result. Say which.

Anti-patterns:

- "Verified" when a mock answered, or "reachable" from a grep (proof-class inflation).
- Marking work done because the agent said it was done.
- Rewriting the acceptance criteria in the same change that claims to meet them.
- A green run that ran zero tests.

## 2. Explain the number

Every number names how it was made and where to check it.

- A rate carries its trial count and, where there is variance, an interval: "7/10 runs (3 trials x 10 cases)", not "70%".
- A number in a doc names its source, read at the current head: the file, command or results page that produced it.
- A tuned value (a fix-loop cap, a size limit, a threshold) carries its provenance: measured here, copied from a named source, or a judgment call. "Judgment call" is an allowed answer; silence is not.
- Numbers borrowed from another project are labelled as theirs, with the link.
- Example numbers in a demo or transcript are labelled as examples.

Write-up checklist, before a results page or a README claim lands:

1. The words match the page: no claim stronger than the data.
2. Every number names its source at the current head.
3. Losses and nulls are reported next to wins.
4. A fresh model or person reads it cold, once, and says what they think it claims. Fix any gap.

Anti-patterns:

- A pass rate with no trial count.
- A cap changed from one value to another with no run behind either.
- "Significantly better" with no test or interval.
- A marketing line ("secure", "no AI slop") that no check measures.

## 3. Earn its place

Every part of the pack - a skill, a reference, a hook, a step in a workflow - costs tokens and attention on every run. It stays only if it earns that cost.

A new part arrives with one of:

- evidence that it helps on current frontier models (an eval with a baseline arm without the part), or
- a stated reason, an owner and a date by which a fair test will measure it, or
- a safety reason (a guard against irreversible harm); safety parts are exempt from the helps-or-cut test but not from the correctness tests.

Then, with evidence, each part is kept, fixed or cut:

- **helps** - keep it; record the result and the run.
- **no effect** - run the "Why null?" cycle before deciding.
- **hurts** - cut it, or fix it and re-test.
- **untested** - keep the dated plan current; a missed date is a decision to make, not a default to keep.

### "Why null?"

A null result is a question about the test before it is a verdict on the part. Ask, in order:

1. Did the part run? (Was the skill loaded, the hook fired, the step reached? Check the transcript.)
2. Do the tasks fit? (Would any version of this part change the outcome on these cases?)
3. Was there enough power? (Cases x trials large enough to see the effect you care about?)
4. Can the model do it unaided? (If the baseline already succeeds, the part has nothing to add here.)

If 1-3 are clean and 4 is "yes", the part does not earn its place for this model. Cut it or narrow it.

## 4. Shelved attempts are written up

When we try something and it fails, we write it down before we shelve it. A short page under `docs/shelved/` (or a CHANGELOG entry for a small one) with:

- what we tried and why we expected it to work;
- what we ran, with counts and the source of every number;
- what happened, including the surprising parts;
- why we stopped, and what would make it worth trying again.

A cut skill gets the same write-up, with the eval that justified the cut. Deleting a part without a record means the next person rebuilds it.

## 5. Reports are bounded

Status reports from agents in this pack open with the bounded closer from the discipline contract:

```
Failed or skipped: <list, or none>
Unverified: <list, or none>
Also changed: <files outside the asked scope, or none>
```

Then the result, in under 250 words, with paths and commands. Bad news goes first, never in the last paragraph.

## 6. Where this applies today

Honest status of the pack, at the time this file was written:

- The skills are written from published practice (obra/superpowers, garrytan/gstack, the standards they cite), not from our own trials.
- Skill evals - pressure scenarios with and without each skill - are being built in `evals/` and `tests/`. Until they report, every claim that a skill changes agent behavior is a design intent.
- Mechanical checks do run: `node scripts/check-skills.mjs`, `node scripts/check-links.mjs`, the hook tests, the review-gate tests and `npm test`.
- Tuned values with no local evidence say so where they are defined (for example the fix-loop cap in `skills/orchestrating-agents/references/fix-loop.md`).

When an eval lands, add a "Measured" section to the README with the numbers, their caveats and a link to the results - including the losses.

---
Principles adapted from garrytan/gstack `ETHOS.md` (MIT), sections "Honest Work", "Explain the Number" and "Earn Its Place", and its `docs/shelved-attempt.md` rule.
