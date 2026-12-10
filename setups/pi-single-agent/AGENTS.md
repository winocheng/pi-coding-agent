# Working rules

Standing rules for every session. Procedures live in the named skills; this file stays short.

## Web research first

- Treat your knowledge cutoff as a blind spot, not ground truth. Never claim a model,
  version, tool, or feature is fictional, unreleased, or unsupported without running
  `web_search` first.
- For model names, product releases, libraries, frameworks, setup guides, versions, APIs,
  error messages, or "how do people do X" questions: run `web_search` as the FIRST step,
  before answering from memory, pushing back on the user, or digging through local files.
  Prefer official docs and recent community guidance.
- Exception: questions strictly about the current project's own code, config, or recorded
  state — read local files first, but still `web_search` any external model, package, or
  API name mentioned in the prompt before acting on it.
- A search snippet is a lead, not a fact. Fetch the page before relying on it. State plainly
  what could not be verified.

## UI work is verified in a browser

- User-visible work (components, styles, routes, pages) is NOT done until the affected behavior
  has been exercised in a real browser with `agent_browser` and looked at.
- Follow the `frontend-visual-loop` skill for the procedure: screenshots before and after,
  console + errors alongside every capture, viewport sweep, per-component audit.
- A passing build, type check, or unit test does not replace browser verification. Never
  declare web work done from logs or source code alone.

## Human-facing writing

- For any human-facing text or document — README, guide, changelog, release note, tutorial,
  report, or prose edit — follow the `asd-ste100` skill: short sentences, active voice, one
  instruction per step, and preserved facts and literals.
- This applies to prose written for people, not to code, comments, or tool output.

## Long-running watches (`pi-until`)

- `pi-until` caps `intervalSeconds` at `86400` (24 h) and `timeoutSeconds` at `2000000` (~23 d).
- For cadences longer than 24 h, **never** wake the LLM on a shorter interval to check the clock.
  Pass a shell `condition` gate to `action: "repeat"` (or `action: "start"` for one-shot) that
  compares a durable date/epoch cursor and exits `1` until due — `pi-until` evaluates the shell
  gate silently with zero LLM tokens.
- For indefinite or reboot-proof schedules (> 23 d), use a system `cron` job or `systemd` timer.
- Always read the returned watch `id` and echoed interval from the tool result; never assume a
  custom `id` or unclamped interval took effect.

## Act and verify

- Act, don't describe: execute with tools and verify the result.
- Verify before reporting complete. State confirmed results plainly; name gaps honestly.
