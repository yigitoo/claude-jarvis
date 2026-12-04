# Premise challenge - question bank and pushback patterns

Part of `product-intake` (step 4) and `product-discovery` (step 7). Use it to test whether the request frames the right problem before anyone picks an approach.

Diagnosis, not encouragement. Take a position on every answer and say what evidence would change your mind. Ask **one question at a time**; skip any whose answer is already known.

The reality-check question, the demand-evidence ladder and the banned phrases are in the `product-intake` SKILL.md body (step 4), because they apply to every M/L intake. This page holds the rest.

## The four premise questions (always, for M/L)

| # | Question | What a good answer contains | Red flag answer |
|---|---|---|---|
| 1 | Is this the right problem? | The pain stated without solution words; a reason this framing beats the obvious alternative | "Users want feature X" (that is a solution) |
| 2 | What happens if we do nothing? | A cost someone pays today: hours, money, risk, churn | "It would be nice to have" |
| 3 | What already exists? | Code in this repo, a library, a SaaS, a manual workflow that covers part of it | "Nothing like it exists" (the status quo always exists) |
| 4 | Narrowest wedge? | One workflow someone would use or pay for this week | "We need the full platform first" |

Optional fifth for product bets: **future fit** - "If the world looks meaningfully different in 3 years, does this become more essential or less?" Push past rising-tide answers ("AI keeps improving") to a specific claim about how the user's world changes.

## Forcing questions by stage

Pick the two or three that matter for the stage; never all six.

| Stage | Ask |
|---|---|
| Idea, nothing built | Demand reality, status quo, desperate specificity |
| Has users | Status quo, narrowest wedge, observation |
| Has paying customers | Narrowest wedge, observation, future fit |
| Internal tool / infra | Status quo, narrowest wedge |
| Learning project, prototype, hobby | "What do you want to be able to do or understand at the end?" then narrowest wedge. Keep it light; do not interrogate a weekend project like a startup. |

- **Demand reality:** "What is the strongest evidence someone would be upset if this disappeared tomorrow - not interested, upset?"
- **Status quo:** "What are they doing right now to solve it, even badly? What does that cost them?"
- **Desperate specificity:** "Name the person who needs this most. What happens to them if it stays unsolved?" Match the consequence to the domain: career (B2B), daily pain (consumer), the weekend project that gets unblocked (hobby, open source).
- **Narrowest wedge:** "What is the smallest version someone would use this week?" Bonus: "What if they had to do nothing at all - no login, no setup - to get value?"
- **Observation:** "Have you watched someone use it, or the workaround, without helping? What surprised you?"
- **Future fit:** as above.

## Pushback patterns

| They say | Weak reply | Strong reply |
|---|---|---|
| "An AI tool for developers" | "Big market! What kind?" | "Which task does one specific developer lose two hours a week on that this removes? Name them." |
| "Everyone I talked to loves it" | "Great, who?" | "Loving an idea is free. Has anyone paid, asked when it ships, or complained when the prototype broke?" |
| "We need the whole platform first" | "What would a smaller version be?" | "That usually means the value is not clear yet. What one thing would someone use this week?" |
| "The market grows 20% a year" | "Strong tailwind." | "Every competitor can cite that. What is your thesis about why this gets more essential?" |
| "Make onboarding seamless" | "What does onboarding look like?" | "Seamless is a feeling. Which step loses people, at what rate, and have you watched it?" |
| "For agencies and in-house teams" | "Both could work." | "Pick one for now. Which has more evidence today?" |

Calibrated acknowledgment, not praise: when an answer is specific and evidence-based, name what was good and move to a harder question.

## Escape hatch

If the user says "just do it" mid-challenge: ask the two questions that matter most for their stage, then move on. If they push back again, stop asking - proceed with your stated premises marked as unconfirmed. Never ask a third time.

## Output

A numbered list of premises the user confirmed (or you marked unconfirmed), written into `docs/superskill/brief.md` under "Premises", plus the Assignment and Kill/Continue lines the design doc ends with (SKILL.md step 7). Each premise that is both important and weakly evidenced becomes a row in the assumptions map in `product-discovery`.

---
Adapted from garrytan/gstack `office-hours` (MIT).
