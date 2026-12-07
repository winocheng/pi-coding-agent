---
name: code-review
description: Perform a spec-aware code review of uncommitted changes, worker diffs, or a branch against OpenSpec specs, DESIGN.md invariants, and observed verification checks. Use when reviewing a worker's completed task, auditing `git diff` before committing, checking spec compliance, or when the user asks for a code review or "check these changes".
---

# Spec-Aware Code Review

Review changes for correctness, spec compliance, and scope discipline before accepting or
committing them. Ignore trivial formatting nitpicks when a formatter/linter owns style.

## Step 1: Gather ground truth

1. Inspect the working tree:
   ```bash
   git status --short
   git diff --stat
   git diff
   ```
2. Read the governing context for the change:
   - Active `openspec/changes/<name>/{proposal,design,tasks}.md` and `specs/` (if present).
   - Root `DESIGN.md` and `openspec/config.yaml` (if present).
   - The worker's `WORKER RESULT` block (if reviewing delegated work).

## Step 2: Check against five criteria

1. **Spec & invariant compliance:** Does the diff satisfy every requirement of the delegated
   task and respect architectural invariants (e.g., data boundaries, determinism rules, no
   unapproved changes to canonical specs)?
2. **Correctness & edge cases:** Trace error paths, null/empty inputs, boundary conditions,
   state transitions, and resource cleanup. Look for logic bugs, regressions, or silent
   failures.
3. **Scope discipline:** Are all changed files directly tied to the single delegated task? Flag
   unrelated refactors, stray debug code, secrets, or gitignored artifacts.
4. **Verification honesty:** Confirm the required package checks from `openspec/config.yaml`
   (e.g., `ruff`, `pyright`, build, or `frontend-visual-loop` screenshots + console checks for
   UI changes) were actually run and passed. Re-run any missing check yourself before approving.
   Never accept a claimed test or CI pass in a repo with no test suite or CI.
5. **Docs & bookkeeping:** If the task introduced new commands or changed behavior documented
   in `README.md` / `AGENTS.md`, verify those updates are included or queued.

## Step 3: Report findings and verdict

Keep findings concrete and actionable — cite exact file paths, line numbers, what is wrong,
and the exact fix required:

- **Blocker:** Bugs, spec violations, failing checks, missing verification, or out-of-scope
  mutations. Must be fixed before ticking `tasks.md` or committing.
- **Note (non-blocking):** Minor follow-ups or deferred cleanups.

End with an explicit verdict:
- **APPROVE** — safe to tick the task / commit.
- **REQUEST CHANGES** — send only the numbered blocker list back to the worker with exact
  correction instructions.
