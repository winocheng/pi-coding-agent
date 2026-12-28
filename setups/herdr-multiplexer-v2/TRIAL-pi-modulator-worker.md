# Trial & Configuration Runbook: `@pathguided/pi-modulator` on `~/.pi-worker`

**Status:** Pending controlled trial on target server. **Blocked on Pi ≥ 1.9** — the target
runs 1.8.0 (1.11.0 available as of 2026-12-23); the upgrade is a separate decision requiring
a compatibility pass over our extensions, pi-until, and transparent-compact. Node
prerequisite met (v26.14.0 ≥ 22.19.0). Verified 2026-12-24: not installed in any profile.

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

1. Temporarily export in the shell or `herdr-worker` spawn command:
   ```bash
   PI_MODULATOR_MODE=silent PI_MODULATOR_NO_REVIEW=1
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
   ```bash
   PI_MODULATOR_MODE=active PI_MODULATOR_ROLE=chat PI_MODULATOR_NO_REVIEW=1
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

1. Run 1–2 tasks with:
   ```bash
   PI_MODULATOR_MODE=active PI_MODULATOR_ROLE=build PI_MODULATOR_NO_REVIEW=1
   ```
   *(Do **not** pass `--modulator-spec`; OpenSpec remains the spec source of truth.)*
2. Check:
   - [ ] Workhorse habit rules fire usefully (`use-edit-tools`, `batch-calls`,
         `green-checkpoint`, `diff-hygiene`, `inspect-diff`).
   - [ ] Worker does **not** stall or ask for a `.modulator/specs/.../spec.md` file or fail to
         emit `--- WORKER RESULT ---`.
   - [ ] No extra isolated review calls are spawned (`PI_MODULATOR_NO_REVIEW=1` respected).

---

## 4. Permanent Configuration (If Trial Passes)

### 4.1 Update `herdr-worker` spawn environment

In `setups/herdr-multiplexer/files/bin/herdr-worker`, pass the chosen environment variables
when launching `~/.pi-worker`:

- Always set `PI_MODULATOR_NO_REVIEW=1`.
- Set `PI_MODULATOR_ROLE=chat` (or `build` if Phase C passed cleanly).
- Optional stack auto-detection (no prompt tokens needed): if `package.json` exists in `cwd`,
  also pass `PI_MODULATOR_STACK=typescript-node`.

### 4.2 Minimal worker prompt tweak (1 bullet)

In `setups/herdr-multiplexer/files/worker/APPEND_SYSTEM.md`, under
`## Working and reporting back`, add:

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
