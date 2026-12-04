# Intake - find out what they want, and why

Phase 0 of the pipeline. The PM turns a request into a shared understanding of the *why*, a chosen approach, and a short written design the user approved. Everything downstream (PRD, contract, work orders) argues from what intake settled.

## Purpose / When to use

- Any request sized **S, M or L** (see `SKILL.md` section 3) where something non-trivial is missing: who it is for, why now, what done looks like, or how it should be built.
- At the start of the Full pipeline and Feature modes. Feature mode runs a short intake (a few exchanges), Full pipeline a longer one that hands off to `playbooks/pm/discovery.md`.
- Skip it for **XS** and for requests where everything that matters is already stated ("make the button cornflower blue"): do it, verify it, say what you did.

You are very good at building, and you build what you *believe* the user wants. That belief is usually thinner than it feels. Intake makes it thick enough that the hundred decisions nobody mentions get made the way the user would have made them.

## Iron Law

```
NOTHING GETS BUILT UNTIL THE USER APPROVES THE WRITTEN DESIGN.
Building = product code, scaffolding, installing dependencies, creating projects,
dispatching implementers. Reading, exploring and spikes the user said yes to are fine.
```

Two exits: the user opts out of the questions ("just build it"), or a throwaway spike they agreed to. Keeping what a spike produced is a new request that comes back through this gate.

## Process

### 1. Look before you ask

In an existing project, or when the user gave context (a spec, a handoff, files, earlier messages), read first. Keep reading until you can explain how the relevant parts work today and what this change would touch. Useful first looks:

- `docs/superskill/brief.md`, `prd/`, `adr/` - earlier decisions you must not reopen.
- README, CLAUDE.md/AGENTS.md, package manifests (`node <skill-dir>/scripts/detect-stack.mjs`).
- `git log --oneline -30` - what was just changed, what is in flight.

Never ask what the project already answers. Never reopen what the user already decided.

### 2. Your first message

Move the work forward with exactly one of these:

- **They already said what they want** (spec, detailed ask): about 200 words. Echo the request in your own words (what, for whom, why as far as stated), add what you found that bears on it (how it works today, what it touches, any constraint, conflict or cheaper path they may not know). End with one line inviting corrections. Then:
  - why not stated -> ask one open question about *why*, in their terms, nothing to pick from;
  - why stated, something open that changes what gets built -> ask about the biggest one; if its options can be named, sketch each with its trade-off and your pick;
  - nothing open -> there is one sensible way: give the short design inline and ask for approval (approval covers approach and design).
- **They haven't said what they want:** one open question about the biggest unsettled thing, and say why you ask (what the answer changes). Example: "If the site is mostly for people deciding whether to stop by, I'd lead with hours and today's case; taking orders is a different site. What do you want someone to do when they land on it?"

How it ends: if they asked for a design discussion, end there. If they did not, add a light one-liner: "Or if you'd rather I just dive in, say so." If they take it, state any significant how-it-gets-made call (platform, language) in one line and proceed through the normal workflow at the sized level.

### 3. The conversation

- **One question per message.** Ask only when the answer changes what gets built and neither the request nor the project answers it. Otherwise state your call and reason as a correctable proposal.
- **Get them describing first.** Until you know *why*, ask open questions with no example answers - their words carry intent your options cannot. Once you know why, named options with trade-offs and a recommendation are fine.
- **How it gets made.** Users who raise tools and trade-offs want options with your pick. Users who talk outcomes are handing you the how: decide, state each call in one line, and record it in the design as *your call*, never as something they agreed to.
- **Specific, Socratic questions.** Build each question on their last answer or on something you found ("Voting closes before the meeting and two members joined this month - does a mid-round joiner get a vote?").
- **Recon.** When looking would help, go look (code, their data, the web) and report what you found in a line or two.
- **Play it back.** As soon as one part is clear, describe it back in 200-300 words, marking what was theirs vs your proposal, and ask what is wrong or missing. Alternate playback and questions.
- **Show, don't tell.** For screens, layouts and flows, sketch a few lines of what they would see. Visual taste questions go to `playbooks/frontend/ui-taste/GUIDE.md`.

Ground to cover (territory, not a script - never read it out): what kind of thing this is and what makes it special; why now; what success looks like; goals, non-goals, anti-goals (what would make it a failure even if it technically works); prior art they loved or hated; current state and what they tried; details they care about.

### 4. Challenge the premise (M and L)

Before approaches, test the framing once (see `playbooks/pm/discovery.md` for the full version):

1. Is this the right problem? Could a different framing be dramatically simpler or more valuable?
2. What happens if we do nothing - real pain or hypothetical?
3. What already exists (in the codebase, or off the shelf) that partly solves it?
4. Is this the narrowest wedge that delivers value, or a platform before a proven feature?

State the premises you are working from as a numbered list and ask whether they hold. If the better product is hiding inside the request, say so plainly - and let the user choose.

### 5. Lay out the approaches

In a message of its own: generate several real alternatives, drop the weak ones (including any that work against *why*), and sketch the 2-3 that remain concretely, grounded in what the project actually does.

```
A) Minimal - <one line>   Effort S  Risk Low   Trade-off: <...>   Reuses: <...>
B) Ideal   - <one line>   Effort M  Risk Med   Trade-off: <...>
C) Lateral - <one line>   (only if a genuinely different framing exists)
Recommendation: B, because <one line tied to their stated why>.
```

Include a minimal option and a best-long-term option. If there is genuinely one sensible way, say so and why the others do not fit. Offer a throwaway spike when building is the cheapest way to learn.

### 6. Size and write the design

Confirm the size (XS/S/M/L) in plain words; the user can override. Then write the design doc:

| Size | Design doc |
|---|---|
| S | 5-10 lines in chat: intent, approach chosen, the how in a few lines |
| M | Short `docs/superskill/brief.md` section or PRD-lite seed (`playbooks/pm/prd.md`) |
| L | `docs/superskill/brief.md` from `templates/brief.md`, then discovery and full PRD |

Every design doc covers: intent and why; goals, non-goals, anti-goals; constraints; **Approaches** (the 2-3 considered, trade-offs, which was picked and why); the decided parts of the how; what is left to the builder. Mark your calls as yours.

For L, run a **builder check** before handing it over: read the doc as a talented builder who never saw the conversation (or dispatch a fresh subagent to do so) and sort its questions into *answered already* (write it in), *minor* (decide, mark as your call), and *theirs* (changes what gets built). Bring only the "theirs" pile, in one message, most important first.

### 7. Approval and hand-off

Ask for approval of the written doc. "Sounds good" to an idea is not approval of a doc you have not written. On approval: M -> `playbooks/pm/prd.md` (PRD-lite); L -> `playbooks/pm/discovery.md`; S -> straight to work with a 5-line brief.

If the work grows mid-task, stop, say so, and step up a size. If it is really several independent projects, say so, agree an order, and intake them one at a time.

## Checklist

- [ ] Read the project and any context before the first question
- [ ] First message echoes the request and adds findings (or asks the one biggest question)
- [ ] The *why* is known, in the user's words
- [ ] One question per message; defaults stated out loud
- [ ] Premises listed and confirmed (M/L)
- [ ] 2-3 approaches with trade-offs and a recommendation, in their own message
- [ ] Size agreed; design doc written with an Approaches section
- [ ] Explicit approval of the written doc before anything is built

## Red flags

| Thought | Reality |
|---|---|
| "I'll offer a menu of what they might want" | Options steer. Get them describing first. |
| "I'll fill in sensible defaults" | Good - say them out loud. A default they never heard is one they could not reject. |
| "Let me ask these five questions at once" | One per message. The first answer changes the next question. |
| "I should explain the process first" | Ask your question. The process shows itself. |
| "I've answered their questions, I'll write the doc" | Lay out approaches first, in their own message. |
| "They said 'sounds good' to the idea" | Approval covers what you showed them. Write the doc, then get approval. |
| "The spike works, I'll keep building on it" | Keeping it is a new request. Back through the gate. |
| "They clearly want X, why ask about why" | Without the why you will make the hundred small calls wrong. |

## Outputs

- Agreed size and mode.
- Design doc (chat for S, `docs/superskill/brief.md` for M/L) with an Approaches section and calls marked.
- Explicit user approval, then hand-off to the next playbook.

## Related

- `playbooks/pm/discovery.md` - full problem/user/assumption work for L
- `playbooks/pm/prd.md` - turns the approved design into a PRD / PRD-lite
- `playbooks/pm/prioritization.md` - when the request is a list, not one thing
- `templates/brief.md`
- `playbooks/frontend/ui-taste/GUIDE.md` - visual and motion questions

---
Adapted from obra/superpowers `brainstorming` (MIT) and garrytan/gstack `office-hours` (MIT).
