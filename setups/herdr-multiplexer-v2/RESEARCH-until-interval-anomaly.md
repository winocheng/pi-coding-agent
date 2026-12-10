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

## Cause: resolved from `pi-until` source (2026-12-10)

Inspection of `joelhooks/pi-until` (`src/command.ts:74-80` and `src/command.ts:249`) confirms
the root cause and a much cleaner fix:

1. **Hard schema cap (`maximum: 86_400`).** `untilParameters` defines `intervalSeconds` with
   `minimum: 1, maximum: 86_400` (24 hours) and `timeoutSeconds` with `maximum: 2_000_000`
   (~23.1 days). Passing `432000` (5 days) violates the schema; the model had anchored on its
   earlier `43200` typo within the valid range.
2. **Built-in zero-token shell `condition` gate on `repeat`.** `recurringCommandFrom` calls
   `gateFrom(params, context, false)` — meaning `action: "repeat"` accepts an optional
   side-effect-free shell `condition`. While `condition` exits non-zero, `pi-until` skips the
   follow-up silently (**zero LLM wakes, zero tokens**). The agent only wakes when `condition`
   exits `0`.

### Recommended zero-token 5-day pattern

Replace the ungated 12 h no-op wake with a gated `repeat` (e.g., `intervalSeconds: 86400` or
`3600`, `timeoutSeconds: 2000000`) whose shell `condition` checks the durable cursor in
`CONFIGURATION_GUIDE.md`:

```bash
last=$(grep -oE 'Status checked [0-9]{4}-[0-9]{2}-[0-9]{2}' CONFIGURATION_GUIDE.md | tail -n1 | awk '{print $3}')
[ -n "$last" ] && [ $(( ($(date +%s) - $(date -d "$last" +%s)) / 86400 )) -ge 5 ]
```

- Days 1–4: the shell gate exits `1` silently (0 tokens).
- Day 5: exits `0` → wakes the agent once → agent checks the Neon gate and updates
  `Status checked <today>` → silent again for the next 4 days.
- For one-shot multi-day alarms (< 23 days): `action: "start"` with
  `condition: "[ $(date +%s) -ge <target_epoch> ]"` and `intervalSeconds: 3600` (or `86400`).
- For indefinite / reboot-proof schedules (> 23 days): use a Debian `cron` job or `systemd`
  timer instead of a session-owned `pi-until` watch.

This pattern is now encoded as a standing rule in
[`../../pi-single-agent/AGENTS.md`](../../pi-single-agent/AGENTS.md) so every `pi` and
`pi-orch` session applies it automatically.

## Previous workaround (superseded)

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
