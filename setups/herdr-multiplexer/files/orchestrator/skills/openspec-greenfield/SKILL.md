---
name: openspec-greenfield
description: Build a new project from scratch with the OpenSpec umbrella-roadmap pattern. Use when starting greenfield work, creating an umbrella or roadmap change, proposing child changes for an MVP, planning a from-empty repository, or when the user says "greenfield", "from scratch", "new project", "umbrella roadmap", or "start the MVP", even if they do not say "skill". Bundled with the orchestrator profile; it drives propose, apply, and archive with worker delegation.
---

# OpenSpec greenfield: the umbrella-roadmap pattern

Start a from-empty project with one umbrella change (the roadmap) and small child changes
(one per feature). Keep each session's context tight and each review tractable. The full
guide, paste-ready config block, and worked examples live in
`references/umbrella-roadmap-pattern.md` — read it before the first umbrella proposal.

## Roles

You are the orchestrator. You own `openspec/` and Markdown edits, proposals, reviews, task
ticks, archive bookkeeping, and commits. Delegate implementation to the worker one numbered
task at a time; the worker never edits `openspec/`, ticks tasks, or commits. Read the
generated OpenSpec skills through that split: a step that edits artifacts or commits belongs
to you, even when the skill text addresses a single implementer.

## The loop

1. **Create the umbrella.** Propose one change whose `tasks.md` lists *child changes to
   create*, grouped logically (scaffolding, core workflow, evidence/export, packaging) — not
   implementation steps. Run a dependency pass over the ordering before finishing the
   proposal. Then stop: the human reads, reorders, and cuts the roadmap. It is theirs.
2. **Work one child at a time.** Propose the child change with its own proposal, specs,
   design, and tasks. Review it against root `DESIGN.md` and the umbrella. Apply it by
   delegating one numbered task per worker pass; review each diff against the specs, verify
   observed check outputs, tick the task only after review passes, commit at group
   boundaries. Spawn a fresh worker per child change.
3. **Adjust as you learn.** The roadmap is a guide, not a contract. When implementation
   teaches something, update the umbrella via `openspec-update-change` — never silent scope
   drift inside a child.
4. **Archive as you go.** Archive each finished child; its deltas merge into
   `openspec/specs/`. Archive the umbrella last. Perform the bookkeeping below in the same
   commit as the archive move.

## Bookkeeping the CLI will not do

Archiving moves the change and merges deltas. Nothing else. In the same commit you must:

- Tick the child's line in the umbrella `tasks.md` (at archive time, not implementation time).
- Refresh every stale count or status claim (README, AGENTS.md, estimation notes). Find them
  by searching their wording; take numbers from `openspec list --json`, `ls openspec/specs/`,
  and `ls openspec/changes/archive/` — never from memory.
- State in the summary that the bookkeeping was committed, or say plainly that it was not.

Put these duties in `openspec/config.yaml` → `operations.<apply|archive>.guidance`, not in
generated files and not only in prose. The config channel survives `openspec update` and
rides the code path the bundled workflow already walks (`operationGuidance`). The reference
file carries the paste-ready block, the folded-scalar (`>-`) parse trap, and the checks that
the guidance actually reaches the workflow.

## Invariants

- Generated OpenSpec skills stay byte-identical to CLI output (`.agents/skills/` on 2.x,
  `.pi/skills/` on 1.x). `openspec update` reverts hand edits silently. Operation duties go
  only in the config guidance key.
- OpenSpec 2.x ships skills only: no `/opsx-*` slash commands exist. Name the skill or the
  phase (`openspec-propose`, `openspec-apply-change`, `openspec-archive-change`,
  `openspec-update-change`, `openspec-explore`, `openspec-sync-specs`).
- Keep change-specific requirements in the change artifacts; keep cross-cutting engineering
  rules in root `AGENTS.md`; keep role rules in the role prompts.
- Report only observed verification output. Never claim a passing test, lint, or CI run that
  was not run.

## What to expect

More tokens per session (specs + code + history); a roadmap that changes; bugs that specs
cannot prevent. Match model strength to task. The pattern buys resumability: any session can
pick up from reviewed artifacts instead of memory.
