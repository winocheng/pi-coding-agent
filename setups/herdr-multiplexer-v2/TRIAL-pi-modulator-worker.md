# Trial & Configuration Runbook: `@pathguided/pi-modulator` on `~/.pi-worker`

**Status:** Trial completed 2026-12-28 — all phases pass (§6); permanent `build` config
applied (§4). Prerequisites met (pi 1.12.0, node v26.14.0). Compatibility review:
[`REVIEW-modulator-build-compat.md`](./REVIEW-modulator-build-compat.md) — APPROVE.

**Why worker-only:** `~/.pi-worker` runs `deepseek-v4.1-flash-1214` (the exact workhorse model
family `pi-modulator` was built and tuned for). General `pi` (`~/.pi/agent`) and `pi-orch`
(`~/.pi-orchestrator`) run `qwen4-max` and do **not** need `pi-modulator`.

---

## 1. Prerequisites

`pi-modulator` v2 requires **Node.js `>= 22.19.0`** and **Pi `>= 1.9`** (uses Pi 1.9+
`agent_before_settle` / `agent_settled` hooks).

```bash
node -v
pi --version
```

Checked 2026-12-24: `node v26.14.0` ✓; `pi 1.8.0` ✗ (needs ≥ 1.9). Upgrade Pi first and
verify all four profiles (`pi`, `pi-orch`, worker, designer) plus their extensions
(role-guard, decision-guard, 429-reclassify, herdr-agent-state, image-gen, pi-until,
transparent-compact) still load and behave before installing `pi-modulator`:

```bash
npm install -g @earendil-works/pi-coding-agent@latest
pi --version
```

---

## 2. Install Scoped to `~/.pi-worker` Only

Do **not** install into `~/.pi/agent` or `~/.pi-orchestrator`. Scope the install strictly to
`~/.pi-worker`:

```bash
PI_CODING_AGENT_DIR="$HOME/.pi-worker" pi install git:github.com/PathGuided/pi-modulator
```

Verify it loaded only in the worker profile:

```bash
grep -n "pi-modulator" ~/.pi-worker/settings.json
grep -n "pi-modulator" ~/.pi/agent/settings.json ~/.pi-orchestrator/settings.json || true
```

---

## 3. Controlled Trial Procedure

Always keep **`PI_MODULATOR_NO_REVIEW=1`** during testing and production: `pi-orch`
(`qwen4-max`) already serves as the stronger, fresh-context reviewer of the worker's diff.

### Phase A — Silent (shadow) baseline (1–2 real OpenSpec tasks)

Observe which rules would fire on `deepseek-v4.1-flash-1214` with zero prompt/tool injection:

1. Put the session in silent mode (review is already off via `disabled_rules`, §4):
   ```text
   /modulator silent
   ```
2. Run 1–2 normal OpenSpec tasks through `pi-orch` → `~/.pi-worker`.
3. Inspect what matched and how often rules fired:
   - Inside a worker pane: `/modulator status` and `/modulator explain`
   - From shell (locate the installed CLI path under `~/.pi-worker/`):
     ```bash
     node "$(find ~/.pi-worker -path '*/pi-modulator/src/cli/modulator.mjs' | head -n 1)" scorecard
     ```

### Phase B — Active `chat` mode (safe default)

1. Switch to active `chat` mode:
   ```text
   /modulator active
   /modulator chat
   ```
2. Run 2–3 real tasks and check:
   - [ ] Tier A recovery & compaction rules work smoothly (`edit-mismatch`, `missing-path`,
         `recover-truncated-write`, `shell-output-compact`, `offload-large-output`).
   - [ ] Reading offloaded large outputs does **not** trigger false `outside_workspace` blocks
         from `bash-decision-guard.ts`.
   - [ ] `role-guard.ts`, `herdr-agent-state`, and `pi-agent-browser-native` behave normally.
   - [ ] Worker still ends every turn with a clean `--- WORKER RESULT ---` block.

### Phase C — Optional `build` role test (DeepSeek habit guards)

Only if Phase B looks clean, test whether `build` role adds value without fighting your
`WORKER RESULT` turn-end contract:

1. Run 1–2 tasks after:
   ```text
   /modulator build
   ```
   *(Do **not** attach a spec; OpenSpec remains the spec source of truth.)*
2. Check:
   - [ ] Workhorse habit rules fire usefully (`use-edit-tools`, `batch-calls`,
         `green-checkpoint`, `diff-hygiene`, `inspect-diff`).
   - [ ] Worker does **not** stall or ask for a `.modulator/specs/.../spec.md` file or fail to
         emit `--- WORKER RESULT ---`.
   - [ ] No extra isolated review calls are spawned (`PI_MODULATOR_NO_REVIEW=1` respected).

---

## 4. Permanent Configuration (applied 2026-12-28: build)

### 4.1 `herdr-worker` spawn environment — applied

`herdr-worker spawn` now exports `MODULATOR_ROLE=build MODULATOR_MODE=active` into the new
pane before `herdr agent start` (pi reads env from the pane shell; `herdr agent start` has
no env passthrough). Corrections to the original plan:

- The env names are `MODULATOR_ROLE` / `MODULATOR_MODE` — **no `PI_` prefix**
  (`extensions/modulator.ts:1859-1861`).
- There is **no `MODULATOR_NO_REVIEW` env var**; always-no-review is enforced by
  `disabled_rules: fresh-self-review` in `/root/.config/modulator/config.json` (persisted
  2026-12-28; worker-scoped in effect because only `~/.pi-worker` loads modulator).
- The optional `PI_MODULATOR_STACK` env var does not exist; stack packs auto-detect
  (proven in trial: uv, pnpm, typescript-node, ruff, pytest). Skipped deliberately.

### 4.2 Minimal worker prompt tweak (1 bullet) — applied

Added to `setups/herdr-multiplexer/files/worker/APPEND_SYSTEM.md` under
`## Working and reporting back`:

```markdown
- When a runtime guard appends a current file excerpt, nearby path list, offloaded-output
  path, or regression/hygiene reminder, act on it directly instead of re-reading entire files
  or re-running noisy commands.
```

Leave `setups/herdr-multiplexer/files/orchestrator/APPEND_SYSTEM.md` unchanged — `pi-modulator`
stays completely transparent to `pi-orch`.

---

## 5. Rollback / Disable

- **Instant kill switch (keeps package installed):** set `PI_MODULATOR_OFF=1` or run
  `/modulator off` inside the worker pane.
- **Full removal from `~/.pi-worker`:**
  ```bash
  PI_CODING_AGENT_DIR="$HOME/.pi-worker" pi uninstall git:github.com/PathGuided/pi-modulator
  ```

---

## 6. Trial results (2026-12-28, target server)

Setup: installed worker-scoped only (verified: other profiles 0 matches); prerequisites met
(node v26.14.0, pi 1.12.0). Modes switched with runtime commands (`/modulator review-off`,
`/modulator silent|active|chat|build`) — no env-var or shell-config changes. Trial tree:
scratch clone of hoi-toi at `/tmp/modulator-trial` (real unchecked tasks; production trees
untouched). Delegation done directly by the supervising session instead of via `pi-orch`
for control; tasks and verification commands are the project's own.

### Phase A — silent baseline (task: codenames 1.1)

- Footer: `modulator: chat [silent] [no-review] · 35 rules`; packs auto-detected
  (universal, uv, pnpm, typescript-node, ruff, pytest).
- Scorecard: **Injected bytes 0, Deliv 0**; Opps 14, Sel 11, Supp 3, Prop 11, Fail 0.
  Rules that fired: `offload-large-output` (3 opps), `shell-output-compact` (11 opps,
  8 sel, 3 suppressed by `conflict_single_change_per_target`). Cache hit 90.4%.
- Worker delivered task 1.1 with a clean `WORKER RESULT`; scope limited to the new
  codenames package + its test file. Independently re-verified from `backend/`:
  12 passed, ruff clean. No review calls (`no-review` respected).
- Observation: worker context reached compaction during the task (default summary
  compaction in the worker profile); Phase B watches behaviour across it.

**Phase A verdict: pass** — silent mode observes without injecting, as designed.

### Phase B — active `chat` (task 1: codenames 1.2)

- Scorecard after task: Opps 20, Sel 17, Supp 3, **Deliv 6**, Fail 0; **injected bytes
  25 284 (all mid-turn)** via `shell-output-compact`; cache hit 94.5%.
- `offload-large-output`: 3 opps, 0 deliveries so far — the offload↔decision-guard
  interaction is not yet exercised; task 2 adds a full-suite `-v` run to trigger it.
- Worker delivered 1.2 with clean `WORKER RESULT` (34 passed, ruff/pyright clean, full
  suite 559 passed); independently re-verified 34 passed + ruff clean from `backend/`.
- Scope stayed in the two codenames paths. **Zero** `outside_workspace` hits or guard
  refusals in the worker session; role-guard and herdr state behaved normally.
  Browser integration not exercised (no UI task in scope).

**Phase B task 1 verdict: pass** — active chat injects usefully with no guard conflicts.

### Phase B — task 2 attempt (decrypto 1.2): dependency catch

- Worker ended `NEEDS_INPUT`: task 1.2 requires the DecryptoEngine from 1.1, absent from
  the tree; no files changed. Correct boundary behaviour (delegation order error by the
  supervisor, not a modulator fault). Resolved by delegating 1.1 first, then 1.2.
- **Offload interaction exercised and clean**: `offload-large-output` Deliv 2 (5 284 bytes)
  after the full-suite `-v` run; cumulative Deliv 9, injected 36 215 bytes, cache hit 95.0%;
  **zero** `outside_workspace` hits or guard refusals in the session — reading offloaded
  output did not false-block.

**Phase B task 2 attempt verdict: pass with correction** — dependency caught, offload clean.

### Phase B — task 2 retry (decrypto 1.1)

- `DONE`, clean `WORKER RESULT`; scope limited to the decrypto package + its test file.
  Independently re-verified: 32 setup tests passed, ruff clean; worker-reported full suite
  591 passed. Zero false guard blocks. Active injections continued without conflicts.

### Phase B — task 3 (decrypto 1.2) and verdict

- `DONE`: registration in `games/__init__.py` + REST discovery test; independently
  re-verified (1 passed, ruff clean). Scope exact.
- Final B scorecard: Opps 27, Sel 22, Supp 5, **Deliv 11**, Fail 0; injected 41 979 bytes
  (all mid-turn); cache hit 96.9%; zero `outside_workspace`/refusals across the session.
- Checklist: Tier A recovery/compaction rules fired without conflicts; offloaded-output
  reads did not false-block; role-guard/herdr-state normal; every turn ended with a clean
  `WORKER RESULT`; the one `NEEDS_INPUT` was a correct dependency catch, resolved by relay.

**Phase B verdict: pass** — active `chat` mode is safe and useful on this setup.

### Phase C — `build` role (task: codenames 1.3)

- Footer `modulator: build [no-review] · 35 rules`; no spec attached, no `.modulator/`
  directory created, no stall. `DONE` with clean `WORKER RESULT`; independently re-verified
  (37 codenames tests passed, ruff clean); scope exact.
- Build gates fired: `environment-facts` (1 start delivery, 545 B), `limit-command-time`
  (5), `limit-test-time` (1), `python-pytest-before-finish` (1 delivery, **1 win** — caught
  a finish without the required test run). `fresh-self-review`: 1 opp, **suppressed**
  (`rule_disabled`), Direct spend n/a — no isolated review calls.
- Workhorse habit rules (`use-edit-tools`, `batch-calls`, `green-checkpoint`,
  `diff-hygiene`, `inspect-diff`): no firing opportunities this session (worker behaviour
  already conformed); neither helped nor hindered — recorded honestly as unexercised.
- Final scorecard: Opps 40, Sel 32, Supp 8, **Deliv 21**, Fail 0; injected 48 561 B;
  cache hit 94.4%. Suppressions: session_limit 2, single-change-per-target 5,
  rule_disabled 1.

**Phase C verdict: pass** — build gates add finish safety without fighting the
`WORKER RESULT` contract; habit rules unexercised, not proven.

### Overall verdict and recommendation

**Trial pass (A silent, B active chat, C build).** No guard conflicts, no false
`outside_workspace` blocks, no review spend, clean turn-end contract throughout, one
correct dependency catch. Injected bytes stayed mid-turn only (0 start bytes in chat).

**Interim safety applied (2026-12-28):** `modulator config set disabled_rules
fresh-self-review` → `/root/.config/modulator/config.json`. Only the worker profile loads
modulator, so this is worker-scoped in effect; it enforces the runbook's always-no-review
rule for future spawns. Defaults remain `mode=active`, `role=chat`.

**Pending owner decision (runbook §4):** permanent role — `chat` (0 start bytes, proven
in B) or `build` (C passed; adds finish gates with one observed win; habit rules
unexercised). Code-level compatibility review of `build` vs this setup:
[`REVIEW-modulator-build-compat.md`](./REVIEW-modulator-build-compat.md) — **APPROVE**, no
blockers (input mutation is timeout-param only; finish holds bounded; no hook/tool/git
conflicts). If permanent config is adopted, apply §4.1 (herdr-worker env passthrough
incl. `PI_MODULATOR_NO_REVIEW=1`) and the §4.2 worker-prompt bullet. Until then the
interim config above keeps spawns safe. Trial tree `/tmp/modulator-trial` left for
inspection (real completed work: codenames 1.1–1.3, decrypto 1.1–1.2, uncommitted).
