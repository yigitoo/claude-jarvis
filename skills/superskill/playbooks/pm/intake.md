# PM: Intake

Turn a request into a shared understanding of **what** the user wants and **why**, pick an approach, and size the work - before anything gets built.

Adapted from superpowers `brainstorming` (look before you ask, one question at a time, approaches before design) and gstack `/office-hours` (challenge the premise, find the better product inside the request). See `NOTICE.md`.

## When to use

- Any new product, feature, MVP, or change whose behavior is not fully specified.
- The router (SKILL.md section 2) sent you here for Full pipeline or Feature mode.
- Skip for XS work: if everything that matters is in the request ("make the button label 'Save'"), do it and say what you did.

## The Iron Law

```
NOTHING GETS BUILT UNTIL THE USER HAS APPROVED THE APPROACH
AND THE SHORT WRITTEN BRIEF (OR PRD) THAT RECORDS IT.
```

Building includes product code, scaffolding, installing dependencies, creating projects, and dispatching implementers. Reading and exploring are fine. One exception: a throwaway **spike** the user said yes to. It stays labeled throwaway; keeping it is a new request that comes back through intake.

## Process

### 1. Look before you ask

In an existing project, or when the user handed you context (a spec, a handoff, files, earlier conversation), read it first:

- Run `node <skill-dir>/scripts/detect-stack.mjs` and read `docs/superskill/` if it exists (brief, PRDs, ADRs, open work orders).
- Read the code the request touches until you can explain how it works today and what the change would affect.
- Never ask what the project or the context already answers. Never reopen a decision the user already made.

### 2. First message

Pick the shape that moves the work forward:

- **The user already said what they want** (spec, detailed request): about 200 words. Echo the request back in your own words (what, for whom, why). Add what you found that bears on it - a constraint, a conflict, a cheaper path. End with one line inviting corrections. If they did not say *why*, ask that: one open question in their terms.
- **They did not:** one open question about the biggest thing the request leaves unsettled, and why you are asking (what the answer changes about what gets built).
- **Nothing is open and there is one sensible way:** end with the short design itself (approach, one line on why not the others, the design in a few lines) and ask for approval.

If they did not ask for a planning conversation, add a light one-liner: "Or if you'd rather I just dive in, say so." If they take it, state any significant how-it-gets-made choice in one line and proceed at the smallest sensible size.

### 3. The conversation

- **Ask only when the answer would change what gets built** and neither the request nor the project answers it. Otherwise state your call and reason as a proposal they can correct.
- **One question per message.** Build each on their last answer.
- **Get them describing first.** Until you know *why*, ask open questions with no menu attached - options steer.
- **Read who owns the how.** Someone who talks about trade-offs wants options with your pick. Someone who talks about outcomes is handing you the how: decide and state each call in a line.

Territory to cover (never read it out as a questionnaire):

- what kind of thing this is, and what makes it special
- who it is for (a named person or role, not "everyone") and the job they hire it for (JTBD)
- why now, and what success looks like to them
- goals, non-goals, and anti-goals (what would make it a failure even if it technically works)
- prior art they loved or hated; what exists today; what they tried
- constraints: deadline, budget, stack, compliance, team

### 4. Challenge the premise (M and L only)

Before proposing solutions, run four checks and state the result plainly - take a position, and say what evidence would change it:

1. **Right problem?** Could a different framing give a much simpler or more valuable product?
2. **Do-nothing test.** What happens if we build nothing? Real pain or hypothetical?
3. **Status quo.** What spreadsheet/Slack/manual workaround is the user living with now? That is the real competitor.
4. **Narrowest wedge.** What is the smallest version someone would use (or pay for) this week? Platform before proof is a red flag.

Write the premises you are working from as numbered statements and ask the user to confirm or correct them. For a new product, hand off to `discovery.md` here.

### 5. Lay out the approaches

In a message of its own: two or three real alternatives, grounded in what the project already uses, each with what it trades off. Drop options that work against *why* they want it. Recommend one and say why. If there is genuinely one sensible way, say so and why the others do not fit.

### 6. Size the work

State the size in plain words using SKILL.md section 3 (XS / S / M / L); the user can override. If it grows mid-task, stop, say so, and step up a size. If the request is really several independent projects, say so, agree on an order, and take them one at a time.

### 7. Write it down and get approval

| Size | Artifact | Where |
|---|---|---|
| XS | none | - |
| S | 5-10 line brief in chat | chat (optionally `.superskill/briefs/`) |
| M | `brief.md` then PRD-lite | `docs/superskill/brief.md`, `prd/<slug>.md` via `prd.md` |
| L | `brief.md`, discovery notes, full PRD | via `discovery.md` and `prd.md` |

Create the brief with `node <skill-dir>/scripts/new.mjs brief "<title>"` (template: `../../templates/brief.md`). It records: intent and why, users, goals / non-goals / anti-goals, constraints, approaches considered and the one chosen, open questions, and which calls were yours (marked "PM call").

Present it, list the calls you made so they can check them, and ask for approval. Approval of an idea is not approval of a document you have not written.

## Checklist

- [ ] Read the project and the given context before the first question
- [ ] Know *why*, in the user's words
- [ ] Named user/ICP and the job to be done
- [ ] Goals, non-goals, anti-goals
- [ ] Premise checked (M/L): right problem, do-nothing, status quo, wedge
- [ ] 2-3 approaches laid out, one recommended
- [ ] Size stated
- [ ] Brief written; PM calls listed; user approved

## Red flags

| Thought | Reality |
|---|---|
| "I'll offer a menu of what they might want" | Options steer. Get them describing first. |
| "I'll fill in sensible defaults silently" | Say them out loud. A default they never heard is one they could not reject. |
| "Let me ask five questions at once" | One per message. The best next question depends on the last answer. |
| "They said 'sounds good' to the idea" | Approval covers what you showed. Write the brief and get it approved. |
| "The premise is obviously right" | Run the four checks anyway; it takes a minute and sometimes halves the work. |
| "Interest means demand" | Waitlists and praise are not demand. Usage and money are. |
| "The spike works, I'll keep building on it" | Keeping it is a new request. Back through intake. |
| "This is too small for all this" | Then size it XS/S and skip the ceremony - that is allowed. |

## Outputs

- Agreed understanding of *why*, chosen approach, size.
- `docs/superskill/brief.md` (M/L) or an in-chat brief (S).
- Next step: `discovery.md` (new product / L), `prd.md` (M), or straight to `planning.md` / the discipline playbook (S).

## Links

- Next: [discovery.md](discovery.md), [prd.md](prd.md), [planning.md](planning.md)
- Positioning early: [../marketing/positioning.md](../marketing/positioning.md)
- Template: [../../templates/brief.md](../../templates/brief.md)
