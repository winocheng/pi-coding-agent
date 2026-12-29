# Code-level review: pi-modulator `build` mode vs this setup

**Reviewed:** 2026-12-28, against the installed worker-scoped checkout
(`~/.pi-worker/git/github.com/PathGuided/pi-modulator`) and the Phase C session record.
**Question:** will permanent `build` mode conflict with role-guard, bash-decision-guard,
qwen-429-reclassify, herdr-agent-state, the WORKER RESULT contract, pi-until watches, or
Collie? **Verdict: APPROVE** — no blockers; five non-blocking notes below.

## Surfaces traced (with citations)

1. **Tool-input mutation cannot evade our guards.** `tool_call` can sync mutated input
   (`extensions/modulator.ts:2053-2092`; v2 path `src/adapters/pi/pi-hooks.mjs:1299`,
   rewrite sync ~1390). The only command-affecting transforms are
   `src/transforms/normalize-tool-input.mjs:261-269` — sets the bash tool's **`timeout`
   parameter**, leaves `command` untouched — and whitespace trim (:127-136). No `env`/
   `timeout`/`bash -c` wrapping exists, so role-guard and decision-guard regexes see the
   same command string in either handler order. Read-range widening touches only `read`
   inputs, which worker rules do not restrict.
2. **Finish holds are bounded continuations, compatible with watches.**
   `agent_before_settle` returns `{entries:[hidden custom_message], continue:true}`
   (`extensions/modulator.ts:2156-2177`) within refusal limits (packs/universal/README.md:28-30).
   pi-until `watch-cmd` fires on final idle + seq change, so continuations only delay the
   wake; the `WORKER RESULT` block stays in the transcript for the orchestrator's
   fresh-block check. Hidden messages (`display:false`) do not pollute Collie's chat.
   Empirical Phase C: **0** settle holds, **0** guard refusals, **0** git-write attempts.
3. **No hook conflicts.** v2 `message_end` only records (`extensions/modulator.ts:2029-2033`,
   returns undefined) — the 429 reclassifier's in-place message transform is untouched.
   `session_compact` resets check tracking (:1937-1939): after a worker compaction, finish
   gates may re-demand checks (note 2). `turn_start/turn_end/model_select/input` are
   bookkeeping or command routing only.
4. **No tool-name collisions.** Registered tools: `modulator_review_diff`,
   `modulator_artifact`, `modulator_complete_build`, `modulator_complete_review`
   (:1442, :1456, :1551, :1701). Phase C worker called `modulator_complete_build` once,
   naturally, without prompt changes.
5. **Git writes are snapshot-only and guard-invisible.** `hygiene-checkpoint.mjs:385-405`
   captures a tree hash via disposable `GIT_INDEX_FILE` + `git add -A` + `git write-tree`
   (documented zero mutation of live index/HEAD/worktree); `git diff --check` (:289) is
   read-only. These run in modulator's own process, not the bash tool, so worker git bans
   are neither triggered nor violated. `green-checkpoint`/`diff-hygiene` hold finish and
   demand fixes — never commits (packs/universal/README.md:28-33).
6. **Self-review stays off.** `disabled_rules: fresh-self-review` persisted in
   `/root/.config/modulator/config.json`; Phase C scorecard shows the review opportunity
   suppressed (`rule_disabled`), Direct spend n/a. The review-depth tool lockdown
   (`modulator.ts:2055-2058`) only engages while a review runs — never under our config.
7. **Build-mode cost is known and small.** `environment-facts` start injection 545 B
   (chat: 0 start bytes); limit rules deliver guidance/timeout params, not command wraps.

## Notes (non-blocking)

1. Keep `disabled_rules: fresh-self-review` permanently (runbook: orchestrator is the
   reviewer). Already persisted; re-verify after any modulator update.
2. After worker compaction, finish gates may re-demand verification commands (tracking
   reset). Bounded refusals prevent stalls; observed none in B/C despite two compactions.
3. Temp-index snapshots write dangling objects into `.git/objects`. Harmless; `git gc`
   prunes them. No tracked-state mutation.
4. Habit rules (`use-edit-tools`, `batch-calls`, `green-checkpoint`, `diff-hygiene`,
   `inspect-diff`) had no firing opportunities in the trial — unproven, not proven safe.
   Watch the first production build tasks for refusals or stalls.
5. `limit_command_time` raises the bash timeout to 1800 s for unbounded commands (pi
   default 120 s). Long worker commands can therefore run longer; decision-guard scoring
   and pi-until watches are unaffected (separate mechanisms).

## Verdict

**APPROVE** permanent `build` mode (with note 1 config) for `~/.pi-worker`. `chat` remains
the zero-start-byte fallback. Apply runbook §4.1/§4.2 only on owner decision; this review
removes the compatibility objection to either choice.
