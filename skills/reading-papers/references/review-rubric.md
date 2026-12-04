# Review Rubric (modeled on NeurIPS / ICLR reviewer guidelines)

Use for "review this paper", "is this paper good", "would this get accepted", or before betting time on reproducing a result. Sources (checked 2026-12-04): NeurIPS 2024 Reviewer Guidelines (neurips.cc/Conferences/2024/ReviewerGuidelines), NeurIPS Paper Checklist (neurips.cc/public/guides/PaperChecklist), ICLR 2025 Reviewer Guide (iclr.cc/Conferences/2025/ReviewerGuide). Scales below are NeurIPS's; venues change forms yearly - if the user targets a specific venue/year, fetch its current form.

## 1. The four ICLR questions (answer these first)

1. What is the specific question and/or problem tackled by the paper?
2. Is the approach well motivated, including being well-placed in the literature?
3. Does the paper support the claims? (Includes whether results are correct and scientifically rigorous.)
4. What is the significance of the work? Does it contribute new knowledge and sufficient value to the community?

If you cannot answer 1 in two sentences, the review is not ready (or the paper is unclear - that is a finding).

## 2. Review form (NeurIPS field order)

| Field | What to write |
|---|---|
| Summary | What the paper claims and does, neutrally, no critique. The authors should recognize their paper. |
| Strengths and weaknesses | Organized by the four dimensions below. Specific, with pointers. |
| Questions | Things an author response could resolve; each question should be able to change your score. |
| Limitations | Did the authors address limitations and negative societal impact? Suggest what is missing. |
| Ethics flag | Only if there is a genuine ethics concern. |
| Soundness | 4 excellent / 3 good / 2 fair / 1 poor |
| Presentation | 4 excellent / 3 good / 2 fair / 1 poor |
| Contribution | 4 excellent / 3 good / 2 fair / 1 poor |
| Overall | 1-10 scale below |
| Confidence | 1-5 scale below |

Overall (NeurIPS): 10 award quality, 9 very strong accept, 8 strong accept, 7 accept, 6 weak accept, 5 borderline accept, 4 borderline reject, 3 reject, 2 strong reject, 1 very strong reject.

Confidence (NeurIPS): 5 absolutely certain, familiar with related work, math/details checked carefully; 4 confident but not absolutely certain; 3 fairly confident, math/details not carefully checked; 2 willing to defend but likely missed central parts or related work; 1 educated guess.

Be honest about your own confidence: if you did passes 1-2 only, confidence is at most 3.

## 3. Four dimensions (NeurIPS "Strengths and Weaknesses")

**Originality** - Are the tasks or methods new? A novel combination of known techniques counts ("This can be valuable!"). Is it clear how it differs from prior work? Is related work adequately cited?
Check: find the closest prior paper yourself (Semantic Scholar search on the method's key idea). State the delta in one sentence.

**Quality** - Technically sound? Claims supported by theory or experiments? Methods appropriate? Complete work or work in progress? Are authors honest about weaknesses?
Check: run the claims-vs-evidence audit (section 5).

**Clarity** - Clearly written and organized? Enough information for an expert to reproduce the results? Give constructive suggestions, not "unclear".

**Significance** - Are results important; will others build on them? Does it address a difficult task better than prior work, advance the state of the art demonstrably, or provide unique data, conclusions or approach?

Guidance worth keeping: authors should be rewarded, not punished, for being upfront about limitations. A "no" on a checklist item is not by itself grounds for rejection. Do not dwell on minor formatting.

## 4. NeurIPS Paper Checklist as an audit list

Ask each of these; a missing answer is a question for the authors, not an automatic reject.

1. Claims - do abstract and intro accurately reflect contributions and scope?
2. Limitations - strong assumptions, robustness, scope discussed?
3. Theory - all assumptions stated, complete proofs provided?
4. Reproducibility - enough to reproduce the main results?
5. Open access - code and data with instructions?
6. Experimental details - splits, hyperparameters, how they were chosen, optimizer?
7. Statistical significance - error bars / CIs / tests reported and *defined* (what variability, how computed)?
8. Compute - hardware, time, total compute, including failed/preliminary runs?
9. Code of ethics conformance
10. Broader impacts
11. Safeguards for high-misuse-risk releases
12. Licenses of existing assets credited and respected
13. New assets documented
14. Crowdsourcing / human subjects details
15. IRB approvals
16. Declaration of LLM usage when it is part of the core method

## 5. Claims-vs-evidence audit (the core of Quality)

For each claim, record: pointer, n (seeds/runs), variability measure, verdict.

| Check | What good looks like | Red flags |
|---|---|---|
| Baselines | strongest current methods, same tuning budget, re-run in the same codebase | only old baselines; numbers copied from papers with different setups; baselines with default hyperparameters vs a tuned proposal |
| Ablations | each component removed individually; the claimed mechanism shown to cause the gain | one "full vs nothing" ablation; ablations on a different (easier) benchmark than the headline |
| Seeds / variance | >= 5 seeds for cheap settings, intervals defined, CI or bootstrap; RL: IQM + stratified bootstrap CIs (Agarwal et al. 2021) | "3 seeds", undefined shaded regions, best seed reported, std when stderr is meant |
| Effect size | gain reported with its uncertainty; practical significance discussed | 0.3 point gain on a benchmark with 0.5 seed std |
| Compute parity | same FLOPs / steps / params / tuning trials as baselines, or a compute-matched comparison | proposal uses 4x the parameters or tuning trials without saying so |
| Data leakage | clean train/val/test; hyperparameters chosen on validation only; dedup between train and test; LLM contamination checked | test-set early stopping; "we tuned on the benchmark"; random split of time series or near-duplicates |
| Cherry-picking | all standard benchmarks of the area; qualitative samples random or chosen by a stated rule | unusual benchmark subset; "selected examples"; metrics that appear only where the method wins |
| Generalization of claim | claim scoped to what was tested | "works for LLMs" tested on one 125M model |
| Statistical claims | named test, correction for multiple comparisons | "significantly better" with no test |
| Theory-practice gap | experiments test the regime the theorem covers | theorem needs assumptions the experiments violate, unacknowledged |

Verdicts: **Supported** (evidence direct, adequate n, controls present) / **Partially supported** (some conditions or metrics only, weak n, missing control) / **Not supported** (evidence contradicts or does not address it) / **Not tested**.

## 6. Writing the review

- Lead with the summary and your one-sentence assessment.
- Weaknesses ordered by how much they affect the central claim. Each: what, where (pointer), why it matters, what would fix it.
- Questions that could change your score, numbered.
- Separate "fatal" (claim unsupported) from "fixable" (missing detail, presentation).
- Tone: about the paper, never the authors. No "obviously", no sarcasm.
- Score consistency: Soundness 1-2 with Overall >= 6 needs a sentence of justification.

## 7. Example (excerpt, hypothetical paper)

> **Summary.** Proposes X, a regularizer for offline RL that penalizes ... Claims SOTA on 9 D4RL tasks.
> **Assessment.** Interesting idea, but the headline gain is within seed noise on 6/9 tasks.
> **W1 (major, Quality).** Table 2 reports mean of 3 seeds with no intervals; gaps on hopper-medium (0.8) and walker-medium (1.1) are smaller than the std in Fig. 4 (~2.5). Please report IQM with 95% stratified bootstrap CIs over >= 10 seeds.
> **W2 (major, Quality).** Baselines CQL and IQL use numbers from their papers (different D4RL versions, v0 vs v2). Re-run in the same codebase.
> **Q1.** Is the coefficient alpha tuned per task? On which data? If on evaluation returns, this is test-set tuning.
> Soundness 2 (fair), Presentation 3 (good), Contribution 2 (fair). Overall 4 (borderline reject). Confidence 4.

## 8. "Would this get accepted?" questions

You cannot predict reviewer lotteries. Give: your scores, the 1-3 weaknesses most likely to be raised, and what would most change the outcome. Do not promise outcomes.
