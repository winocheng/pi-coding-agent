---
name: grill-me
description: Stress-test a project idea, feature request, or architecture plan with focused, high-leverage questions before writing a spec or code. Use when the user says "grill me", "challenge this idea", "poke holes in this", "interview me before proposing", or brings an underspecified greenfield feature that needs decisions locked down before proposing an OpenSpec change. Do NOT use for clear, bounded bug fixes or trivial edits.
---

# Grill Me (Requirements & Design Interview)

Surface hidden assumptions, scope ambiguities, and design trade-offs *before* committing them
to a proposal or implementation.

## Rules

1. **Read local context first.** If the repo has `DESIGN.md`, `openspec/config.yaml`, or an
   umbrella roadmap (`openspec/changes/*/tasks.md`), read them before asking anything. Never
   ask a question the repo already answers.
2. **Use `ask_user_question` when available** (otherwise ask concisely in chat). Group 2–4
   related questions per round with clear options and a recommended default.
3. **Target decisions that change the architecture or scope**, not trivia:
   - Who/what triggers this, and what is the exact input/output contract?
   - What is explicitly **out of scope** for this slice (v1 vs. later)?
   - What invariants, failure modes, or edge cases must hold?
   - How will completion be verified (observed behavior, static checks, browser loop)?
4. **Push back gently on risky complexity.** If a simpler v1 avoids premature infrastructure
   (extra services, premature abstractions, multi-agent hops), name the trade-off and offer the
   simpler alternative.
5. **Stop when decisions are settled.** Usually 1–3 short rounds are enough. Do not keep
   asking once the remaining details are straightforward implementation choices.

## Output

End with a compact **Settled Decisions** summary ready to feed directly into the `openspec-propose` skill
(or an implementation brief):

```markdown
## Settled Decisions
- **Goal:** <one sentence>
- **In scope (v1):** <bullets>
- **Out of scope (deferred):** <bullets>
- **Key constraints / invariants:** <bullets>
- **Verification plan:** <exact commands or observed checks>
```
