# Research note: the `until` interval anomaly (2026-12-09)

A short study of a tool-parameter failure hit while arming the Neon gate watch, and the
workaround that shipped. Worth keeping: the failure mode is silent, repeatable, and
defeats "just try again".

## What we wanted

A recurring `until` watch, one check every **5 days** (`intervalSeconds = 432000`).
Context: pi 1.8.0, `pi-until` package (`git:github.com/joelhooks/pi-until@main`), watch
`wake: agent`.

## What happened

Seven arms, six cancels. Every result echoed **`about every 43200s`** (12 hours) —
never the intended value:

| # | Watch id | Value intended | Value in result |
|---|---|---|---|
| 1 | `4a627008` | 432000 (typed 43200 — genuine typo) | 43200 |
| 2 | `c64594f1` | 432000 | 43200 |
| 3 | `d9b2c353` | 432000, written "digit by digit" | 43200 |
| 4 | `d824d728` | `432e3` (exponent form) | 43200 |
| 5 | `3014364a` | 432001 (no trailing zero to drop) | 43200 |
| 6 | `70532fea` | 432001 again | 43200 |
| 7 | `34c9e85e` | 43200 **accepted on purpose**, cadence moved into the instruction | 43200 ✅ |

Each failed arm was cancelled before the next (`checks: 0, deliveries: 0` every time —
no stray wakes fired).

## Related observations

- **`timeoutSeconds = 2000000` survived every call.** A big number with six trailing
  zeros serialized correctly, while 432000 lost a zero. So this is not a generic
  trailing-zero truncation.
- **The requested `id` was ignored.** Asking for `id: "neon-gate-watch"` produced
  `4a627008`; `cancel` on the requested name returned `unknown pi-until watch`. Always
  take the id from the start result or `list`.
- **First wake lands minutes after arming**, regardless of interval (stable per-watch
  phase). Do not assume "first check = one interval from now".

## Cause: unknown, two candidates

The agent cannot see the raw JSON it emitted, only the tool results. So this note
records the observation, not a verdict.

1. **Model-side anchoring.** After the first typo, generation may have locked onto the
   token sequence `43200`. Retrying "harder" (digit-by-digit, exponent form, 432001)
   kept reproducing it. This fits a repetition attractor more than a schema bug.
2. **Harness-side coercion.** Some layer between model and tool may normalize or
   rewrite the field. Less likely — `timeoutSeconds` passed through untouched — but not
   excludable from inside the session.

A future study could capture the emitted tool-call JSON (RPC mode or session logs) and
compare it with the start result. That would separate the two candidates.

## Workaround that shipped

Stop fighting the parameter. Accept the interval the tool actually sets, and move the
real cadence into the **immutable instruction** plus a **durable cursor**:

- Watch ticks every 12 h (what the tool insists on).
- Instruction step 0 reads the `Status checked <date>` line in
  `CONFIGURATION_GUIDE.md` ("Tracking the upstream Neon gate").
- Fewer than 5 days since that date → end the turn, no fetches, no edits, one short line.
- 5+ days → full check, then update the date. The guide file is the cursor; it survives
  restarts and compaction.

Cost: a few cheap no-op wakes per real check. Benefit: the cadence no longer depends on
a parameter the pipeline keeps rewriting.

## Lessons

1. **Read the tool result, not your intent.** The start echo is the ground truth for
   what was armed. Verify it before declaring success.
2. **Retrying the same call with "more care" may not help.** Five reformulations of one
   number all collapsed to the same value. Change the design, not the emphasis.
3. **Put cadence logic where it is immutable and inspectable.** Instruction text plus a
   file cursor beat a numeric parameter when the parameter path is suspect.
4. **Cancel cleanly between attempts.** Every cancelled watch reported zero checks and
   zero deliveries — no duplicate work leaked.

## References

- Watch in force: `34c9e85e` ("Neon 403 gate check (5-day cadence)"), expires 2026-12-31.
- Cursor + tracking table: [`CONFIGURATION_GUIDE.md`](./CONFIGURATION_GUIDE.md), step 7.
- `until` tool semantics: session tool schema (repeat, jitter, immutable snapshots).
