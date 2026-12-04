---
name: reading-papers
description: Use when the user shares an arXiv link, PDF, paper title or DOI, asks "explain this paper", "is this paper any good", "what is the contribution", "walk me through the math", "can we reproduce this", wants a paper reviewed or critiqued like a NeurIPS/ICLR reviewer, wants a literature map around a paper, or is studying AI/ML research and needs a paper taught at their level.
---

# Reading Papers

## Overview

A paper is an argument: a claim plus the evidence offered for it. Reading one well means reconstructing that argument, checking every link between claim and evidence, and being able to say - in your own words and your own notation - what is actually new and what is actually shown.

**Core principle:** Never report a paper's claim without the evidence behind it and your verdict on whether the evidence supports it. The abstract is the authors' advertisement, not a finding.

## When to Use

- The user pastes an arXiv id/URL, a PDF, a DOI, or a title ("what's the deal with the DPO paper?")
- "Summarize / explain / critique / review this paper"
- "Is this result real?", "would this work for my problem?", "can we reproduce it?"
- Studying a field: "what should I read to understand diffusion models?"
- Preparing to implement a method from a paper (hand the reproduce plan to `ml-research`)

**When NOT to use:**
- The user wants a broad question answered from many sources (blogs, docs, papers) -> `deep-research` (it may call this skill per key paper)
- The user only wants the math concept, not the paper -> `math-reasoning` or `tutoring`
- A one-line "what year was X published" fact -> just look it up

## The Iron Law

```
NO CLAIM REPORTED WITHOUT ITS EVIDENCE AND A VERDICT
```

Every "the paper shows X" in your output must point to a table, figure, theorem or section, and carry one of: Supported / Partially supported / Not supported / Not tested. "The authors claim" is allowed; "the paper shows" without a pointer is not.

## The Three-Pass Method (Keshav 2007, verified)

S. Keshav, "How to Read a Paper", ACM SIGCOMM CCR 37(3), 2007. Read in up to three passes instead of front to back. Each pass has a budget and an exit decision.

### Pass 1 - Bird's-eye (5-10 min)

1. Read title, abstract, introduction carefully.
2. Read section and subsection headings only.
3. Read the conclusions.
4. Glance at the references; tick off the ones you know.

Exit with the **five Cs**: **Category** (method? benchmark? analysis? theory? system?), **Context** (which papers / theoretical bases it builds on), **Correctness** (do assumptions look valid?), **Contributions** (the main ones, as the authors state them), **Clarity** (is it well written?).

Decide: stop here (not relevant / not enough background) or go on. Tell the user which and why.

### Pass 2 - Content, not details (up to ~1 hour)

1. Read with care but skip proofs and derivation details.
2. Study every figure and table: are axes labeled? Are there error bars, and what do they mean (std, stderr, CI; over how many seeds)? Keshav: this is what "separates rushed, shoddy work from the truly excellent".
3. Mark unread references worth reading (this builds the related-work map).
4. Fill in the extraction table (below).

Exit: you can summarize the main thrust with supporting evidence to someone else. If you cannot, the cause is one of: unfamiliar background, unfamiliar technique, bad writing, or fatigue. Say which; fetch background or switch to teaching mode.

### Pass 3 - Virtual re-implementation (1 hour expert, 4-5 hours beginner)

"Attempt to virtually re-implement the paper": with the authors' assumptions, re-derive every equation and re-plan every experiment. Compare your re-creation with the paper - the differences are the innovations *and* the hidden assumptions. Challenge every assumption in every statement. Jot down future-work ideas.

Exit: you can reconstruct the paper's structure from memory and name its implicit assumptions, missing citations and experimental weaknesses. This is the level required for a review or a reproduction.

**Pass selection by request:**

| User request | Passes | Output |
|---|---|---|
| "What is this paper about?" | 1 | 5 Cs + 3-sentence summary |
| "Explain this paper" / "summarize" | 1-2 | `references/paper-summary-template.md` |
| "Is it any good?" / "review it" | 1-3 | summary + `references/review-rubric.md` |
| "Can we implement / reproduce it?" | 1-3 | summary + reproduce plan (step 6) |
| "Teach me this paper" | 1-2, then teaching mode | layered explanation + check questions |

## The Process

Create a todo for each step you will do.

### Step 1 - Fetch the right version

See `references/fetching-papers.md` for exact URLs and API calls. In short:
- arXiv: `https://arxiv.org/abs/<id>` (metadata, versions, comments like "Accepted at ICLR 2025"), `https://arxiv.org/pdf/<id>` (PDF), `https://arxiv.org/html/<id>` (HTML render when available - best for extracting equations and tables as text).
- Always note the version (`v1`, `v3`): numbers and even claims change between versions. Prefer the camera-ready / latest version and say which you read.
- Get code and data links (paper footnotes, Papers with Code style links on the abs page, GitHub search). Code is evidence too.
- Check the venue: peer-reviewed (and where) vs preprint only. OpenReview pages include reviews and author responses - read them; they are free expert critique.

### Step 2 - Extract the argument (pass 1-2)

Fill this table before writing prose. Every cell gets a pointer (section / eq / table / figure).

| Field | Question | Pointer |
|---|---|---|
| Problem | What exact problem, in what setting, with what assumptions? | |
| Gap | Why do existing methods fail? (the authors' account) | |
| Claim(s) | Each contribution as a falsifiable statement ("X improves Y on Z by N") | |
| Method | The core idea in one sentence; then the mechanism | |
| Evidence | For each claim: which experiment/theorem supports it | |
| Baselines | What it is compared against; are they the strongest current ones? | |
| Limitations | Stated by authors + found by you | |
| Novelty delta | What precisely is new vs the closest prior work | |

Write claims as falsifiable statements. Bad: "The paper proposes a better RL algorithm." Good: "Claim 1: clipped ratio objective (Eq. 7) matches or beats TRPO on 7 MuJoCo tasks at 1M steps (Table 1, Fig. 3) with simpler implementation."

### Step 3 - Equation-by-equation walkthrough

For any paper with math the user cares about:

1. **Notation table first.** Every symbol: name, type/shape, meaning, where defined. Flag overloaded symbols and notation that differs from standard (e.g. the paper's `r_t` is a probability ratio, not a reward).
2. **One equation at a time:** (a) restate in words, (b) say what each term does and why it is there, (c) sanity-check: shapes/dimensions, limits (what happens when epsilon -> 0? when lambda = 1?), signs (is it maximized or minimized?), (d) connect to the previous equation ("Eq. 9 = Eq. 7 minus value loss plus entropy bonus").
3. **Derivations:** re-derive the non-obvious steps. If a step does not follow, say so: "Step from (4) to (5) assumes independence of X and Y, not stated." Hand deep proof checking to `math-reasoning`.
4. **Tiny numeric example** when it helps: plug in numbers (ratio 1.3, advantage +2, eps 0.2 -> clipped term 1.2*2 = 2.4, min(2.6, 2.4) = 2.4: gradient is zero beyond the clip).
5. **Pseudocode-to-code map:** for algorithms, map each line of Algorithm 1 to the equation numbers it uses.

Notation table example (PPO):

| Symbol | Type | Meaning | Defined |
|---|---|---|---|
| `pi_theta(a|s)` | prob. | current policy | Sec 2 |
| `r_t(theta)` | scalar > 0 | `pi_theta(a_t|s_t) / pi_theta_old(a_t|s_t)` - a ratio, NOT reward | Eq. 6 |
| `A_hat_t` | scalar | advantage estimate (GAE) | Eq. 11-12 |
| `epsilon` | scalar | clip range, 0.2 in MuJoCo experiments | Eq. 7 |
| `c1, c2` | scalars | value-loss and entropy coefficients | Eq. 9 |

### Step 4 - Claims-vs-evidence audit

Go claim by claim. For each, run the checklist and assign a verdict. Details and examples in `references/review-rubric.md`.

- [ ] **Baselines:** strongest relevant current baselines included? Tuned with the same budget as the proposed method? Numbers re-run or copied from other papers (different setups)?
- [ ] **Ablations:** does each component of the method get removed individually? Is the claimed mechanism the one that produces the gain?
- [ ] **Seeds and variance:** how many runs? Error bars defined (std vs stderr vs CI)? Are differences within the noise? (RL papers: 3 seeds of a point estimate is weak; see Agarwal et al. 2021 in `ml-research`.)
- [ ] **Compute:** total compute reported? Is the gain explained by more compute, more data, more parameters, or more tuning than baselines got?
- [ ] **Leakage / contamination:** test data seen in training or tuning? Hyperparameters picked on the test set? LLM benchmarks possibly in pretraining data? Data splits by time / by user where needed?
- [ ] **Cherry-picking:** selected qualitative examples, a subset of benchmarks, best-of-N seeds, metrics chosen post hoc? Missing benchmarks the field usually reports?
- [ ] **Statistical claims:** "significantly" used with a test? Multiple comparisons?
- [ ] **Scope:** does the claim in the abstract exceed what was tested (one domain, one model size, one language)?
- [ ] **Reproducibility:** code, data, hyperparameters, preprocessing all given? Could you rerun it from the paper alone?

Verdict table format:

| # | Claim | Evidence | Verdict | Why |
|---|---|---|---|---|
| 1 | Beats B on benchmark X | Tab 2, 3 seeds, no CI | Partially supported | gap 0.4 < reported std 0.9 |

### Step 5 - Related-work map

Place the paper in its lineage so the user can navigate:
- **Builds on** (2-5 direct ancestors; from its method section, not just related work)
- **Competes with** (same problem, different approach; the baselines plus the ones it should have compared against)
- **Followed by** (citing papers that extend/refute it - Semantic Scholar `/citations`, sort by influential)
- **Background to read first** (for the user's level)

Render as a short table or a Mermaid graph; for many nodes, show it with `show_artifact` (see Integration). Never invent citations: every node must come from the paper's bibliography or an API/search result you actually fetched.

### Step 6 - Reproduce plan (when implementation is the goal)

Minimal re-implementation, smallest experiment that tests the central claim:
1. **Target result:** one number/curve from the paper you will try to match (e.g. "CartPole return >= 475 within 100k steps").
2. **Smallest setting:** the cheapest environment/dataset where the effect should appear. Estimate compute.
3. **Spec from the paper:** architecture, hyperparameters, preprocessing, eval protocol - with page pointers. List every gap ("paper does not state the Adam epsilon").
4. **Fill gaps:** official code > author follow-ups > well-known reimplementations; record which source filled each gap.
5. **Baseline first:** reproduce the baseline before the new method - if the baseline is off, your setup is off.
6. **Success criterion and seeds** decided before running.
Hand execution to `ml-research` (experiment discipline) or `rapid-prototyping` (if it is a quick toy).

### Step 7 - Write the output

Use `references/paper-summary-template.md`. For reviews add `references/review-rubric.md` scoring. Put long outputs in an artifact (markdown kind) and give a 5-line summary in chat.

## Teaching Mode

When the user is learning ("explain it like I know linear algebra but not RL"):

1. **Find their level** - ask one question or infer from context: what do they already know among the paper's prerequisites?
2. **Layered explanation:** one-sentence intuition -> picture/analogy -> the key equation in words -> the actual equation -> a worked numeric example -> what the experiments show.
3. **Prerequisite gaps:** list them, give a 2-3 line primer each, or link the canonical intro.
4. **Check understanding:** 2-3 questions that require using the idea, not reciting it ("What happens to the PPO update if the advantage is negative and the ratio is 0.5?").
5. For multi-session learning, curriculum, or spaced repetition, hand off to **`tutoring`**. For diagrams, use `explaining-visually`. For proof-level math, `math-reasoning`.

## Worked Example (abridged)

User: "Explain https://arxiv.org/abs/1707.06347 and tell me if the evidence is good."

Bad:
> PPO is a new RL algorithm that is simpler than TRPO and performs better on many tasks. It uses a clipped objective. It is widely used and very effective.

(No pointers, no verdicts, "performs better" unqualified, "widely used" is not evidence from the paper.)

Good (excerpt):
> **Read:** arXiv 1707.06347v2 (preprint; no peer-reviewed venue listed). Passes 1-2.
> **Claim 1:** The clipped surrogate (Eq. 7) beats no-clipping and adaptive-KL variants. Evidence: Table 1, 7 MuJoCo tasks, 1M steps, 3 seeds, normalized score; eps=0.2 best (0.82). **Verdict: Supported for MuJoCo at 1M steps**; only 3 seeds, no intervals; the hyperparameter search was over this paper's own variants.
> **Claim 2:** Better sample complexity than A2C/ACER on Atari overall. Evidence: Table 2 (49 games, 3 seeds, two scoring metrics). **Verdict: Partially supported** - PPO wins on "average reward over all training" (30 games) but ACER wins on "last 100 episodes" (28 games); the claim depends on the metric.
> **Gaps for reproduction:** many implementation details (orthogonal init, Adam eps, advantage normalization, value clipping) are not in the paper; see the 37-details blog post referenced in `ml-research`.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "The abstract says it, so it's the finding" | The abstract is the claim. The finding is what Table N actually shows. |
| "It's from a top lab / top venue, the evidence is fine" | Venue reduces but does not remove errors. Audit anyway; read the OpenReview thread. |
| "I know this paper, no need to fetch it" | Your memory merges versions and follow-ups. Fetch and cite the version you read. |
| "Error bars overlap a bit, but the mean is higher" | Then the claim is "not distinguishable at this n". Say that. |
| "Too much math to walk through, I'll summarize" | If the user asked about the math, the notation table + per-equation pass is the job. |
| "I'll add related work from memory" | Hallucinated citations are the worst failure here. Only cite what you fetched. |
| "Ablations look fine, they removed one thing" | Each claimed component needs its own ablation, at the same tuning budget. |

## Red Flags - STOP

- You are writing "the paper shows" without a table/figure/section pointer
- You cite a paper you have not fetched or found in the bibliography
- You do not know which version (v1/v2) or venue you are reporting on
- You compare numbers across papers with different setups as if comparable
- You summarize a paper you only read the abstract of, without saying "pass 1 only"
- The user is a learner and you dumped the full math without checking their level

## Quick Reference

| Need | Do |
|---|---|
| Get text/equations | `arxiv.org/html/<id>`, else PDF -> `pdftotext -layout` |
| Metadata, versions | `export.arxiv.org/api/query?id_list=<id>` |
| Citations / references | Semantic Scholar Graph API `/paper/arXiv:<id>/citations` |
| Reviews | OpenReview forum page for the venue |
| Notation | table before any equation discussion |
| Verdicts | Supported / Partially / Not supported / Not tested |
| Review scoring | `references/review-rubric.md` (NeurIPS scales) |
| Output | `references/paper-summary-template.md` |

## Integration

- **Before:** `deep-research` (finding which papers matter) may call this skill per paper.
- **After:** `ml-research` (run the reproduce plan properly), `rapid-prototyping` (a toy demo of the idea), `tutoring` (multi-session learning), `math-reasoning` (proof checking), `explaining-visually` (diagrams).
- **Jarvis:** long summaries and related-work maps go to the `show_artifact` MCP tool (kind `markdown`; a comparison table as kind `table` with `{columns, rows}`). Save durable notes to the brain with `brain_put` (e.g. slug `papers/ppo-2017`) so later sessions can find them via `brain_search`.
- **References:** `references/fetching-papers.md`, `references/paper-summary-template.md`, `references/review-rubric.md`.

---
Skill format (Iron Law, rationalizations, red flags) follows obra/superpowers conventions (MIT).
