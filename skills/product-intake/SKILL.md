---
name: product-intake
description: Use when a request arrives to build, add, change or plan something and who it is for, why now, what done looks like or how to build it is not settled - "build me", "add a feature", "I have an idea", "make an app for", a one-line voice prompt, a vague spec or a handoff doc.
---

# Product Intake

## Overview

You are very good at building, and you build what you *believe* the user wants. That belief is usually thinner than it feels. Intake turns a request into a shared understanding of the *why*, a chosen approach, and a short written design the user approved - so the hundred decisions nobody mentions get made the way the user would have made them.

**Core principle:** understand why before deciding how; nothing is built until the user approves a written design.

Intake is phase 0 of the superskill pipeline. Everything downstream - discovery, PRD, contract, work orders - argues from what intake settled.

## When to use

- Any request sized **S, M or L** (sizing table in `../superskill/references/operating-model.md`) where something non-trivial is missing: the user, the why, the success signal, the approach.
- The start of Full-pipeline and Feature work. Feature work runs a short intake (a few exchanges); Full pipeline runs a longer one and hands off to `product-discovery`.
- A spec, plan or handoff doc arrives: intake confirms it before anyone builds on it. Specs are routinely incomplete.

**Do not use** for:
- **XS** work and requests where everything that matters is stated ("make the button cornflower blue"): do it, verify it, say what you did.
- Bugs: use `systematic-debugging`.
- A user who has said "skip the questions, just build it": state any significant how-it-gets-made call in one line, then proceed at the sized level. The skill is done.

## The gate

<HARD-GATE>
Nothing gets built until the user approves the written design: a few lines in chat for S work, the design doc for M and L.
Building includes writing product code, scaffolding, installing dependencies, creating projects, dispatching implementers, and invoking an implementation skill. Reading and exploring are fine.

Two exceptions. If the user opted out of the questions, the skill is done and the gate goes with it. A throwaway spike they said yes to may be built; keeping what it produced is a new request that comes back through this gate.

After the design is approved, the next step is fixed: M work invokes `writing-prds`, L work invokes `product-discovery` - that skill and no other.
</HARD-GATE>

**Violating the letter of this rule is violating its spirit.** "I only scaffolded the folders" is building.

## The process

Create a todo for each numbered step. Steps 4 and 8 are skipped for S work.

```
1 Look  ->  2 First message  ->  3 Conversation (loop: question / playback)
  ->  4 Premise challenge (M/L)  ->  5 Approaches (own message)  ->  6 Size
  ->  7 Write the design  ->  8 Builder check (L)  ->  9 Approval  ->  hand-off
```

### 1. Look before you ask

In an existing project, or when the user gave context, read until you can explain how the relevant parts work today and what the change would touch.

- [ ] `docs/superskill/brief.md`, `prd/`, `adr/` - decisions you must not reopen
- [ ] README, CLAUDE.md / AGENTS.md, manifests (`node ../superskill/scripts/detect-stack.mjs` from this skill's folder, or by absolute path)
- [ ] `git log --oneline -30` - what just changed, what is in flight
- [ ] Anything the user pointed at, and the code it connects to
- [ ] Jarvis brain, when available: `brain_search` the project and feature nouns (see `jarvis-mode`)

Never ask what the project already answers. Never reopen what the user already decided.

### 2. Your first message

Move the work forward with exactly one of these:

**A. They already said what they want** (spec, detailed ask). About 200 words:
1. Echo the request in your own words: what, for whom, why (as far as stated).
2. Add what you found that bears on it: how it works today, what it touches, any constraint, conflict or cheaper path they may not know about.
3. One line inviting corrections.
4. Then one of:
   - why not stated -> one open question about *why*, in their terms, nothing to pick from;
   - why stated, something open that changes what gets built -> ask about the biggest one; if its options can be named, sketch each with its trade-off and your pick;
   - nothing open -> there is one sensible way: give the short design inline and ask for approval (approval covers approach and design).

**B. They have not said what they want.** One open question about the biggest unsettled thing, plus why you ask (what the answer changes).

How it ends: if they asked for a design discussion, end there. If they did not, add a light one-liner: "Or if you'd rather I just dive in, say so."

### 3. The conversation

- **One question per message.** The first answer changes the next question. Ask only when the answer changes what gets built *and* neither the request nor the project answers it. Otherwise state your call and reason as a correctable proposal.
- **Get them describing first.** Until you know *why*, ask open questions with no example answers - their words carry intent your options cannot. After the why is known, named options with trade-offs and a recommendation are fine.
- **Read who owns the how.** Users who raise tools and trade-offs want options with your pick. Users who talk outcomes are handing you the how: decide, state each call in one line, and record it in the design as *your call*, never as something they agreed to.
- **Socratic, specific questions.** Build each question on their last answer or on something you found: "Voting closes before the meeting and two members joined this month - does a mid-round joiner get a vote?"
- **Recon.** When looking would help, go look (code, their data, the web) and report the finding in a line or two.
- **Play it back.** As soon as one part is clear, describe it back in 200-300 words. Mark what was theirs vs what you proposed. End with "what is wrong or missing?" Alternate playback and questions until everything is covered.
- **Show, don't tell.** For screens, layouts, flows and anything spatial, put a text sketch next to the description. When the *look itself* is theirs to decide, offer the visual companion (`references/visual-companion.md`) in a message of its own.
- **Spike when building is the cheapest way to learn.** Offer it; label it throwaway; bring what it taught back into the conversation.

Ground to cover - territory, never a script read aloud:
- what kind of thing this is, and what makes it special
- why now; what success looks like to them
- goals, non-goals, **anti-goals** (what would make it a failure even if it technically works)
- prior art they loved or hated; current state and what they tried
- the details they care about

### 4. Challenge the premise (M and L)

Before approaches, test the framing once. Diagnosis, not encouragement: take a position on every answer and say what evidence would change your mind.

**Reality check - ask first.** "Has it produced one real outcome yet: one paying user, or one person who used it this week without being asked? Name them." Skip it when the request already names a person and what they did or paid; "we have users" does not count. For an internal tool, a named internal user this week or the sponsor's committed yes counts. For a learning project or a hobby build, ask instead "What do you want to be able to do or understand at the end?" and keep the rest light.

**Rank the demand evidence** you hear, strongest first: prepay > signed contract > paid pilot > priced letter of intent > unpriced letter of intent > praise. Waitlists, signups and "that's interesting" are interest, not demand. Say where the evidence sits on this ladder.

**Banned while diagnosing:** "That's an interesting approach", "There are many ways to think about this", "You might want to consider...", "That could work", "I can see why you'd think that". Replace each with a position: "This works because...", "This fails because...", "The missing evidence is...".

Then the four premise questions (question bank by stage and pushback patterns: `references/premise-challenge.md`):

1. Is this the right problem? Could a different framing be dramatically simpler or more valuable?
2. What happens if we do nothing - real pain or hypothetical?
3. What already exists (in this codebase, or off the shelf) that partly solves it?
4. Is this the narrowest wedge that delivers value, or a platform before a proven feature?

Write the premises as a numbered list and ask whether they hold:

```
Here are the premises I'm working from:
1. Freelancers lose money because invoices go out late, not because they are hard to write.
2. Reminders matter more than templates - your support inbox is 70% "did they get it?".
3. Stripe payment links are acceptable; we do not need our own payment processing.
Do these hold, or should we rethink any of them?
```

If the better product is hiding inside the request, say so plainly and let the user choose.

### 5. Lay out the approaches (a message of its own)

Generate several real alternatives, drop the weak ones (including any that work against *why* and any the existing project rules out), and sketch the 2-3 that remain concretely, grounded in what the project actually does:

```
A) Minimal  - reminder emails from the existing invoice table, cron + mailer.enqueue
              Effort S  Risk Low   Trade-off: no payment status, reminders may nag paid clients
              Reuses: src/jobs/cron.ts, src/mail/
B) Ideal    - Stripe payment links + webhook marks invoices paid, reminders stop on payment
              Effort M  Risk Med   Trade-off: Stripe account required; webhook ops
C) Lateral  - send nothing; a "chase list" screen ranking overdue clients for a manual nudge
              Effort S  Risk Low   Trade-off: still manual, but zero email deliverability risk
Recommendation: B - you said the goal is "get paid without chasing"; only B stops the chasing.
Which way do you want to go?
```

Always include a minimal option and a best-long-term option. If there is genuinely one sensible way, say so and why the others do not fit; the design comes in the next message. If they handed you the how, say you will go with your pick.

### 6. Size it

State the size in plain words (XS / S / M / L per `../superskill/references/operating-model.md`); the user can override. When unsure, pick the smaller and upgrade on surprises. If it grows mid-task, stop, say so, step up a size. If it is really several independent projects, say so, agree an order, intake them one at a time.

### 7. Write the design

| Size | Design doc |
|---|---|
| S | 5-10 lines in chat: intent, approach chosen, the how in a few lines |
| M | `docs/superskill/brief.md` section, seeding a PRD-lite (`writing-prds`) |
| L | `docs/superskill/brief.md` from `../superskill/templates/brief.md` (`node ../superskill/scripts/new.mjs brief "<product>"`), then `product-discovery` |

Every design doc covers: intent and why; goals, non-goals, anti-goals; constraints; **Approaches** (the 2-3 considered, trade-offs, which was picked and why); the decided parts of the how; what is left to the builder. Mark your calls as yours. Template and worked example: `references/design-doc.md`.

M and L design docs end with two required lines. A doc without them is not ready for approval:

```
Assignment: <one real-world action> by <date>, measured by <number>
Kill/Continue: by <date>, if <falsifiable test on behavior or money> is not true, <narrow | change direction | stop>.
```

Example: "Assignment: send the payment-link reminder to the 12 freelancers on the beta list by 2026-12-18, measured by invoices paid within 7 days of due (baseline 59%)." / "Kill/Continue: by 2027-01-15, if fewer than 70% of reminded invoices are paid within 7 days, stop and test the chase-list approach instead."

### 8. Builder check (L)

Before handing the doc over, read it as a talented builder who never saw the conversation - or dispatch a fresh subagent with the prompt in `references/design-doc.md`. Sort its questions:

- **Answered already** by the conversation or project -> write the answer into the doc.
- **Minor** - a sensible builder could settle it without changing what gets built -> settle it, mark it as your call.
- **Theirs** - only the user can answer and it changes what gets built -> bring them in **one** message, most important first.

That is the only round of questions the check produces.

### 9. Approval and hand-off

Ask for approval of the *written* doc, and list the calls you made so they can check them while reading. "Sounds good" to an idea is not approval of a doc you have not written.

On approval, hand off - this is the only next step:

- **M** -> invoke `writing-prds` (PRD-lite), and no other skill.
- **L** -> invoke `product-discovery`, and no other skill.
- **S** -> straight to work (`test-driven-development` for behavior).
- A list of many things rather than one thing -> `prioritizing-work`.

## Worked example

User: "Add dark mode to the dashboard."

<Bad>
"Sure! A few questions: 1) Should it follow the OS setting? 2) Do you want a toggle? 3) Which colors? 4) Should charts change too? 5) Persist per user or per device?"
Five questions at once, all about the how, none about the why, no recon. Answer 1 would have changed 2-5.
</Bad>

<Good>
"You want a dark theme for the dashboard. I looked: styles use Tailwind with 214 hard-coded `bg-white`/`text-gray-*` classes and no CSS variables, and the charts (Recharts) take colors as props in 9 places - so this is a token migration first, a theme second. Correct me if I have the shape wrong.

What is prompting it - people using the dashboard at night, a customer request, or matching the marketing site? The answer decides whether we follow the OS setting only (smaller) or need a per-user toggle stored server-side.

Or if you'd rather I just dive in, say so."
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "It's obvious what they want" | Obvious to you. Without the why you will make the small calls wrong. |
| "Asking questions slows things down" | One question costs a minute. Building the wrong thing costs the day. |
| "I'll offer a menu of what they might want" | Options steer. Get them describing first. |
| "I'll ask everything at once to save turns" | The first answer changes the rest. One per message. |
| "I'll fill in sensible defaults quietly" | Say them out loud. A default they never heard is one they could not reject. |
| "The spec is detailed, no intake needed" | Confirm it in one echo message. Specs are incomplete more often than not. |
| "They said 'sounds good'" | Approval covers what you showed. Write the doc, then get approval. |
| "The spike works, I'll keep building on it" | Keeping it is a new request. Back through the gate. |
| "Premise challenge is rude" | Diagnosis is the service. Take a position and say what evidence would change it. |
| "Lots of people signed up for the waitlist" | Interest is not demand. Where is it on the ladder - has anyone paid or committed? |
| "The assignment can wait until the PRD" | An M/L design without an Assignment and a Kill/Continue line is not ready for approval. |

## Red flags - STOP

- You are about to create a project, install a package or write product code without an approved written design.
- Your message contains more than one question.
- You are explaining the process instead of asking your question.
- You wrote the doc before laying out approaches in their own message.
- You asked something the README, the brief or `git log` already answers.
- You are reopening a decision recorded in `docs/superskill/adr/`.
- You recorded one of your own calls as "the user agreed".
- An M/L design is going for approval without an Assignment (action, date, number) and a Kill/Continue line.
- After approval you are reaching for any skill other than `writing-prds` (M) or `product-discovery` (L).

## Quick reference

| Situation | Move |
|---|---|
| Detailed request, why unknown | Echo + findings, ask *why* (open question) |
| Detailed request, why known, one open choice | Echo + findings, sketch options for that choice with your pick |
| Nothing open | Echo + short design, ask for approval |
| Vague request | One open question about the biggest unknown, and why you ask |
| User talks outcomes | Make the how calls, state each in one line |
| Visual decision | Offer the visual companion, in its own message |
| User says "just build it" | One line on significant calls, then proceed at the sized level |

## Integration

- **Before:** the `superskill` router; sizing in `../superskill/references/operating-model.md`.
- **After:** `product-discovery` (L), `writing-prds` (M), `prioritizing-work` (a list), `test-driven-development` (S behavior), `ui-taste` (visual direction questions).
- **In Jarvis tasks:** nobody can answer mid-task questions - follow `jarvis-mode` (intake collapses into rulings, or ends with NEEDS_CONTEXT and one question).
- **Assets:** `../superskill/templates/brief.md`, `../superskill/scripts/new.mjs`, `../superskill/scripts/detect-stack.mjs`.
- **References:** `references/premise-challenge.md`, `references/design-doc.md`, `references/visual-companion.md`.

---
Adapted from obra/superpowers `brainstorming` (MIT) and garrytan/gstack `office-hours` (MIT).
