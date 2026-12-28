# Design & Setup Runbook: 3-Profile OpenSpec Orchestrator + Worker (v1)

**Status:** Steps 1–9 executed and verified on the target (`minecraft-wino`)
(2026-12-07 – 12-13), including interactive spawn, escalation smoke tests, and the worker
UI loop. Post-verification additions, all recorded in
[`CONFIGURATION_GUIDE.md`](./CONFIGURATION_GUIDE.md) (§12–§23): per-role model split
(worker `deepseek-v4.1-flash-1214`, orchestrator `qwen4-max`; Neon move closed 2026-12-24),
designer role with `generate_image`, Qwen 429 reclassifier, git-write fast path,
orchestrator-only greenfield skill, ColliePWA mobile door live via Cloudflare Tunnel +
Access (phone-verified), transparent-compact orchestrator trial, and accepted
portrait/dialog UX limits.

---

## 1. Architecture Overview

Three Pi profiles live in `$HOME`, sharing one set of credentials, global constitution, and
personal skills. Plain `pi` stays unrestricted for general work; `pi-orch` runs the specialized
OpenSpec greenfield orchestrator and spawns `~/.pi-worker` in a split pane inside the same tab
and checkout (no extra worktree required in v1):

```text
~/.pi/agent/          -> `pi`      General-purpose single agent (unrestricted, full tools)
                                   Owns auth.json, models.json, AGENTS.md, skills/
                                   Extensions: herdr-agent-state, pi-until, rpiv-todo,
                                   pi-web-access, rpiv-ask-user-question,
                                   pi-agent-browser-native, bash-decision-guard

Herdr project tab (cwd = /workspace/<project>, started with `pi-orch`)
┌─────────────────────────────────┬─────────────────────────────────┐
│ Orchestrator (left / top pane)  │ Worker (right / bottom pane)    │
│ pi --agent-dir ~/.pi-orchestrator│ pi --agent-dir ~/.pi-worker    │
│                                 │                                 │
│ Role: OpenSpec planner,         │ Role: single-task implementer   │
│       reviewer, archive & git   │       and verifier              │
│ Edits: openspec/ and *.md ONLY  │ Edits: code/config (NO specs/   │
│        (enforced by role-guard) │        or archive/ or git write)│
│ Extensions:                     │ Extensions:                     │
│  - herdr-agent-state (managed)  │  - herdr-agent-state (managed)  │
│  - pi-until                     │  - role-guard (worker rules)    │
│  - rpiv-todo                    │  - bash-decision-guard          │
│  - rpiv-ask-user-question       │  - pi-agent-browser-native      │
│  - pi-web-access                │                                 │
│  - role-guard (orch rules)      │ Ends every turn with compact    │
│  - bash-decision-guard          │ WORKER RESULT block             │
└─────────────────────────────────┴─────────────────────────────────┘
```

### How it works across multiple projects

- The **agent dirs** (`~/.pi/agent`, `~/.pi-orchestrator`, `~/.pi-worker`) live in `$HOME` and
  define **roles**.
- The **working directory** (`cwd`) defines the **project** (`/workspace/<project>`,
  `/workspace/project2`, etc.).
- Both orchestrator and worker automatically inherit the project's `.pi/` (generated OpenSpec
  skills/prompts), `openspec/config.yaml`, `AGENTS.md`, and `DESIGN.md`. No per-project
  orchestrator boilerplate is needed.
- Plain `pi` (`~/.pi/agent`) can also use the `herdr` CLI to open a workspace and start
  `pi-orch` for you when convenient, without needing a 3-tier supervision chain.

### How the OpenSpec greenfield loop works (no hand-off files in v1)

1. You open a Herdr tab in your project and run `pi-orch`. You talk **only** to the
   orchestrator.
2. **Propose (`openspec-propose` skill):** Orchestrator researches with `pi-web-access`, asks design
   questions with `ask_user_question`, and writes `openspec/changes/<name>/{proposal,design,specs,tasks}.md`
   directly (allowed by `role-guard.ts`).
3. **Apply (`openspec-apply-change`, one numbered task at a time):**
   - Orchestrator spawns the worker once via `herdr-worker spawn`:
     - Landscape pane (`cols >= rows * 2`): splits **right** in the same tab (`--no-focus`).
     - Portrait pane (`cols < rows * 2`): splits **down** in the same tab (`--no-focus`).
   - Orchestrator reads `prev_seq=$(herdr-worker seq <name>)`, prompts the worker with **one
     numbered task** + spec/design paths + verification commands, arms `pi-until` using
     `herdr-worker watch-cmd <name> "$prev_seq"`, and stops its turn.
   - When `pi-until` wakes it, the orchestrator runs `herdr agent read <name> --lines 100`:
     - `STATUS: NEEDS_INPUT` → Orchestrator answers directly if known, or asks **you** via
       `ask_user_question` and relays the answer to the worker.
     - `STATUS: DONE` → Orchestrator reviews `git diff` against `specs/`, `design.md`, and
       root `DESIGN.md`, verifies check outputs, ticks the task in `tasks.md`, and commits.
4. **Archive (`openspec-archive-change`):** Orchestrator archives the child change, ticks the umbrella
   roadmap `tasks.md`, refreshes capability/delivery counts in `README.md`/`AGENTS.md`, and
   commits everything together.

### Ready-to-deploy files in this repo

| Repo path | Target path | Purpose |
|---|---|---|
| [`files/bin/pi-orch`](./files/bin/pi-orch) | `~/.local/bin/pi-orch` | Wrapper launching `pi --agent-dir ~/.pi-orchestrator` |
| [`files/bin/herdr-worker`](./files/bin/herdr-worker) | `~/.local/bin/herdr-worker` | Spawn (auto landscape/portrait), `seq`, `watch-cmd`, `close` |
| [`files/orchestrator/APPEND_SYSTEM.md`](./files/orchestrator/APPEND_SYSTEM.md) | `~/.pi-orchestrator/APPEND_SYSTEM.md` | Specialized OpenSpec orchestrator role prompt |
| [`files/orchestrator/skills/openspec-greenfield/`](./files/orchestrator/skills/openspec-greenfield/SKILL.md) | Orchestrator-only via `skills` in `~/.pi-orchestrator/settings.json` | Umbrella-roadmap greenfield pattern (full guide in `references/`); removes the project's dependency on a guide path |
| [`files/worker/APPEND_SYSTEM.md`](./files/worker/APPEND_SYSTEM.md) | `~/.pi-worker/APPEND_SYSTEM.md` | Single-task OpenSpec worker role prompt |
| [`files/designer/APPEND_SYSTEM.md`](./files/designer/APPEND_SYSTEM.md) | `~/.pi-designer/APPEND_SYSTEM.md` | Designer (visual assets) role prompt; art tasks route here, not to the worker (CONFIGURATION_GUIDE.md §21) |
| [`files/designer/skills/ai-image-generator/`](./files/designer/skills/ai-image-generator/SKILL.md) | Designer-only via `skills` in `~/.pi-designer/settings.json` | Qwen-adapted image prompting framework + QA loop |
| [`files/extensions/image-gen.ts`](./files/extensions/image-gen.ts) | `~/.pi-designer/extensions/` | `generate_image` tool: DashScope-native plan endpoint, saves PNG into the working tree |
| [`files/extensions/role-guard.ts`](./files/extensions/role-guard.ts) | Symlinked into orchestrator, worker & designer `extensions/` | Path-aware edit/write & bash guardrail; designer gets worker-style rules (no-op for plain `pi`) |
| [`files/extensions/bash-decision-guard.ts`](./files/extensions/bash-decision-guard.ts) | Symlinked into all 3 `extensions/` dirs | System One (`/systemone`) bash risk scorer (0–4 rubric + `outside_workspace`) with regex fallback |
| [`files/extensions/qwen-429-reclassify.ts`](./files/extensions/qwen-429-reclassify.ts) | Symlinked into all 3 `extensions/` dirs | Reclassifies Qwen Token Plan TPM throttles (429 `insufficient_quota`) as retryable via `message_end`; regression test in `files/tests/qwen-429-retry/` |
| [`files/bin/test-decision-guard.py`](./files/bin/test-decision-guard.py) | Run on target (no install) | 43-case calibration suite for the decision endpoint; 43/43 PASS on 2026-12-07 (see CONFIGURATION_GUIDE.md §8) |
| [`../../personal-skills/`](../../personal-skills/README.md) | Assembled into `~/.pi/agent/skills/` via `install-skills.sh` | Shared personal skills (`herdr-multiplexer` bundle: all 7 skills) |

---

## 2. Step-by-Step Setup Guide (Run on the target server)

Assume this repo is cloned at `~/pi-coding-agent` on the target machine.

```bash
REPO="$HOME/pi-coding-agent/setups/herdr-multiplexer"
REPO_ROOT="$(cd "$REPO/../.." && pwd)"   # repo root, derived from REPO
```

All later steps use `$REPO` (this setup dir) and `$REPO_ROOT` (the repo root). If you
cloned the repo elsewhere, change only the `REPO` line.

### Step 1: Install prerequisites (`jq`, `openspec`, `agent-browser`)

```bash
apt update && apt install -y jq
jq --version

# Install OpenSpec CLI if not already installed
command -v openspec || npm install -g @fission-ai/openspec
openspec --version

# Install headless agent-browser + Chrome for Testing (for frontend-visual-loop)
npm install -g agent-browser
agent-browser install --with-deps
agent-browser --version
```

> **Debian `root` note:** Chrome for Testing may refuse to launch as `root` without
> `--no-sandbox`. If `agent-browser` fails to launch on `root`, export
> `AGENT_BROWSER_ARGS="--no-sandbox"` in `~/.bashrc` until you migrate to a dedicated non-root
> `agent` user.

### Step 2: Install `pi-orch` and `herdr-worker` wrappers

```bash
mkdir -p ~/.local/bin
ln -sf "$REPO/files/bin/pi-orch"      ~/.local/bin/pi-orch
ln -sf "$REPO/files/bin/herdr-worker" ~/.local/bin/herdr-worker
chmod +x "$REPO/files/bin/pi-orch" "$REPO/files/bin/herdr-worker"

command -v pi-orch herdr-worker
```

### Step 3: Set up shared global constitution and personal skills in `~/.pi/agent`

Keep `~/.pi/agent` as the single source of truth for credentials, `AGENTS.md`, and personal
skills. Assemble the `herdr-multiplexer` skill bundle (all 7 shared skills) using the repo's
[`install-skills.sh`](../../personal-skills/install-skills.sh) script:

```bash
mkdir -p ~/.pi/agent
ln -sfn "$REPO_ROOT/setups/pi-single-agent/AGENTS.md" ~/.pi/agent/AGENTS.md

chmod +x "$REPO_ROOT/personal-skills/install-skills.sh"
"$REPO_ROOT/personal-skills/install-skills.sh" herdr-multiplexer --clean
```

### Step 4: Create `~/.pi-orchestrator` and `~/.pi-worker`

Share credentials, constitution, and skills via symlinks to `~/.pi/agent`. Run plain `pi`
and log in once first, so `~/.pi/agent/auth.json` exists:

```bash
for dir in ~/.pi-orchestrator ~/.pi-worker; do
  mkdir -p "$dir/extensions"
  [ -f ~/.pi/agent/auth.json ] && ln -sf ~/.pi/agent/auth.json "$dir/auth.json"
  [ -f ~/.pi/agent/models.json ] && ln -sf ~/.pi/agent/models.json "$dir/models.json"
  ln -sf ~/.pi/agent/AGENTS.md "$dir/AGENTS.md"
  ln -sfn ~/.pi/agent/skills   "$dir/skills"
done
```

Install the Herdr Pi integration into **both** role dirs so Herdr tracks state and session
resume for orchestrator and worker panes:

```bash
PI_CODING_AGENT_DIR="$HOME/.pi-orchestrator" herdr integration install pi
PI_CODING_AGENT_DIR="$HOME/.pi-worker"       herdr integration install pi
ls -la ~/.pi-orchestrator/extensions/herdr-agent-state.ts ~/.pi-worker/extensions/herdr-agent-state.ts
```

### Step 5: Link role prompts (`APPEND_SYSTEM.md`) and guard extensions

`role-guard.ts` enforces OpenSpec/git boundaries on `~/.pi-orchestrator` and `~/.pi-worker`
only. `bash-decision-guard.ts` links into **all three** profiles to score non-trivial bash
commands via QwenCloud's `decision-model` (or any TypeSafe System One `/systemone` endpoint)
against a 0–4 risk rubric focused on out-of-workspace writes, system/package changes, and
untracked-file deletion:

```bash
# Role prompts
ln -sf "$REPO/files/orchestrator/APPEND_SYSTEM.md" ~/.pi-orchestrator/APPEND_SYSTEM.md
ln -sf "$REPO/files/worker/APPEND_SYSTEM.md"       ~/.pi-worker/APPEND_SYSTEM.md

# Path-aware role guard extension (orchestrator + worker)
ln -sf "$REPO/files/extensions/role-guard.ts" ~/.pi-orchestrator/extensions/role-guard.ts
ln -sf "$REPO/files/extensions/role-guard.ts" ~/.pi-worker/extensions/role-guard.ts

# System One bash decision guard (all 3 profiles; falls back to regexes if unconfigured/offline)
mkdir -p ~/.pi/agent/extensions
ln -sf "$REPO/files/extensions/bash-decision-guard.ts" ~/.pi/agent/extensions/bash-decision-guard.ts
ln -sf "$REPO/files/extensions/bash-decision-guard.ts" ~/.pi-orchestrator/extensions/bash-decision-guard.ts
ln -sf "$REPO/files/extensions/bash-decision-guard.ts" ~/.pi-worker/extensions/bash-decision-guard.ts

# Qwen Token Plan TPM-throttle retry fix (all 3 profiles; see CONFIGURATION_GUIDE.md §18)
ln -sf "$REPO/files/extensions/qwen-429-reclassify.ts" ~/.pi/agent/extensions/qwen-429-reclassify.ts
ln -sf "$REPO/files/extensions/qwen-429-reclassify.ts" ~/.pi-orchestrator/extensions/qwen-429-reclassify.ts
ln -sf "$REPO/files/extensions/qwen-429-reclassify.ts" ~/.pi-worker/extensions/qwen-429-reclassify.ts
```

Configure the System One endpoint in `~/.bashrc` (never commit keys into this repo):

```bash
# Verified 2026-12-07: the legacy Singapore Token Plan gateway serves /systemone with the
# sk-sp- plan key. The new token-plan.maas.qwencloudapi.com gateway 404s on /systemone.
# Regional PAYG hosts (ap-southeast-1.maas.qwencloudapi.com) need a separate sk-ws- key.
export SYSTEMONE_BASE_URL="https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1"
export SYSTEMONE_API_KEY="<your-key>"        # falls back to DASHSCOPE_API_KEY if unset
export SYSTEMONE_MODEL="decision-model"
# Optional thresholds (0..4 scale; defaults tuned 2026-12-08 to reduce false-alarm friction):
# export SYSTEMONE_WARN_THRESHOLD="1.8"      # non-blocking warning notification
# export SYSTEMONE_CONFIRM_THRESHOLD="2.8"   # prompt general/orch, block+escalate worker
# export SYSTEMONE_BLOCK_THRESHOLD=""        # unset = no API hard-block (always overridable via confirm)
```

### Step 6: Configure `settings.json` for each role

> `settings.json` is gitignored on purpose. Edit each file directly on the target machine.

**Plain `pi` (`~/.pi/agent/settings.json`):** Leave your existing general settings as-is.

**Orchestrator (`~/.pi-orchestrator/settings.json`):** Keep `edit` and `write` enabled so
the propose/archive skills and roadmap bookkeeping work (`role-guard.ts` blocks edits
outside `openspec/` and `*.md`). Add the orchestrator-only skill directory:

```json
{
  "defaultTools": ["read", "bash", "edit", "write", "grep", "find", "ls"],
  "skills": ["<repo>/setups/herdr-multiplexer/files/orchestrator/skills"]
}
```

**Worker (`~/.pi-worker/settings.json`):** Full coding tools + auto-trust so spawned workers
do not stall on project-trust dialogs in repos you control:

```json
{
  "defaultTools": ["read", "bash", "edit", "write", "grep", "find", "ls"],
  "defaultProjectTrust": "always"
}
```

*(Per-role defaults are set: orchestrator `qwen-token-plan-individual/qwen4-max`; worker
`qwen-token-plan-individual/deepseek-v4.1-flash-1214` via a worker-scoped `models.json`
entry, because pi's cached catalogue predates that checkpoint — CONFIGURATION_GUIDE.md §20.
Orchestrator moves to Gemini 4 Neon when the billing gate lifts.)*

### Step 7: Install extensions per profile

Install general tools in `~/.pi/agent`, orchestrator tools in `~/.pi-orchestrator`, and
`pi-agent-browser-native` in `~/.pi-worker` (one tool, `agent_browser`, so full-stack
monorepos can move between backend and frontend without respawning):

```bash
# General `pi` (`~/.pi/agent`)
pi install git:github.com/joelhooks/pi-until@main
pi install npm:@juicesharp/rpiv-todo
pi install npm:@juicesharp/rpiv-ask-user-question
pi install npm:pi-web-access
pi install npm:pi-agent-browser-native

# Orchestrator (`pi-orch` -> `~/.pi-orchestrator`)
PI_CODING_AGENT_DIR="$HOME/.pi-orchestrator" pi install git:github.com/joelhooks/pi-until@main
PI_CODING_AGENT_DIR="$HOME/.pi-orchestrator" pi install npm:@juicesharp/rpiv-todo
PI_CODING_AGENT_DIR="$HOME/.pi-orchestrator" pi install npm:@juicesharp/rpiv-ask-user-question
PI_CODING_AGENT_DIR="$HOME/.pi-orchestrator" pi install npm:pi-web-access

# Worker (`~/.pi-worker`)
PI_CODING_AGENT_DIR="$HOME/.pi-worker" pi install npm:pi-agent-browser-native
```

Do **not** install `pi-until`, `rpiv-todo`, or `rpiv-ask-user-question` in `~/.pi-worker`.

### Step 8: Smoke-test all three profiles before your first real project

Run these checks inside a Herdr pane in a throwaway git repo (e.g., `/tmp/herdr-test`):

1. **Check pane geometry JSON** (confirms `herdr pane get` field names on `herdr 0.9.5`):
   ```bash
   herdr pane get "$HERDR_PANE_ID" | jq .
   ```
   Confirm the width/height (`cols`/`rows` or `width`/`height`) fields. If `herdr 0.9.5` uses
   different field names, update `detect_direction()` in [`files/bin/herdr-worker`](./files/bin/herdr-worker).

2. **Verify extension loading on all three profiles:**
   ```bash
   pi -p "Reply OK only."
   pi-orch -p "Reply OK only."
   PI_CODING_AGENT_DIR="$HOME/.pi-worker" pi -p "Reply OK only."
   ```

3. **Verify `role-guard.ts` boundaries:**
   - **Plain `pi`:** can edit `src/app.py` and run `git commit` normally.
   - **Orchestrator (`pi-orch`):** editing `openspec/test.md` or `README.md` **succeeds**;
     editing `src/app.py` or running `sed -i` is **blocked**.
   - **Worker (`~/.pi-worker`):** editing `src/app.py` **succeeds**; editing
     `openspec/specs/foo.md`, running `openspec archive`, `git commit`, or `herdr pane list`
     is **blocked**.

4. **Test landscape/portrait spawn + direct talk-back:**
   - Start `pi-orch` in `/tmp/herdr-test`.
   - Tell `pi-orch`: *"Spawn a worker, ask it to create `hello.py` with one print statement,
     wait for it with `pi-until`, review the diff, and report back without committing."*
   - Verify:
     - Worker opens to the **right** (landscape) or **bottom** (portrait) in the same tab,
       without stealing focus.
     - Orchestrator returns to idle while `pi-until` watches, then wakes and reads the
       `WORKER RESULT` block.

5. **Test question escalation:**
   - Tell `pi-orch`: *"Ask the worker to add a greeting message to `hello.py`, without
     specifying the language."*
   - Verify the worker returns `STATUS: NEEDS_INPUT` and `pi-orch` either answers from context
     or calls `ask_user_question` to ask you, then relays your answer.

### Step 9: Remaining verification and live checks

Run these follow-up checks on the target machine after pulling the latest guard/prompt updates
(and restarting open `pi` panes so updated extensions load):

- [x] **Re-run the 45-case guard calibration suite (Layer 1 + Layer 2):**
      ```bash
      python3 "$REPO/files/bin/test-decision-guard.py" --dry-run   # Layer-1 parity check
      python3 "$REPO/files/bin/test-decision-guard.py"             # live WARN/CONFIRM calibration
      ```
      Verify the loosened `WARN` (`1.8`) / `CONFIRM` (`2.8`) bands, quote-aware Layer-1 rules
      (`FP-01`, `FP-04`), read-only SSH metadata check (`L0-07`), and `user_request` context.
      **Done 2026-12-08: parity 0 mismatches; live 45/45 after fixing the `dd if=` hard-block
      `\b` bug in both guard and suite (CONFIGURATION_GUIDE.md §12).**
- [ ] **Verify portrait split (`--direction down`):** run `herdr-worker spawn` from a portrait
      terminal/phone viewport (`cols < rows * 2`) and confirm the worker pane splits below the
      orchestrator in the same tab without stealing focus.
      *(2026-12-08: detect_direction logic unit-verified (80×60 → down) and a real
      `--direction down` spawn split below in the same tab without focus steal; a real
      phone-viewport auto-detect run is still pending.)*
- [ ] **Run one full OpenSpec greenfield slice on a real project:** exercise
      `openspec-propose` → `openspec-apply-change` (one numbered task delegated to `~/.pi-worker`) →
      `code-review` → `openspec-archive-change` with same-commit umbrella roadmap bookkeeping.
      *(Deferred 2026-12-08: owner will run it manually first; recording format TBD.)*
- [x] **Verify worker UI loop (`agent_browser` + `frontend-visual-loop`):** delegate one
      frontend task to `~/.pi-worker` and confirm it captures screenshots + console errors via
      `agent_browser` and reports observed results cleanly.
      **Done 2026-12-08: PASS on an HTML fixture — screenshots + console capture + asserted
      click behavior, clean WORKER RESULT (CONFIGURATION_GUIDE.md §12).**
- [x] **Configure per-role model split:** set explicit `defaultProvider` / `defaultModel` in
      `~/.pi-orchestrator/settings.json` and `~/.pi-worker/settings.json` instead of inheriting
      `~/.pi/agent`'s default model.
      **Done 2026-12-08: both roles `qwen-token-plan-individual/qwen4-max` (cheaper than
      qwen3.8-max); verified in the worker footer. Orchestrator moves to Gemini 4 Neon once
      credentials are configured.**
- [x] **Optional web-fetch tuning:** Exa API key is already configured for `pi-web-access`;
      optionally enable `fetchContent.curl` in `web-search.json` if plain fetches hit bot walls.
      **Done 2026-12-08: curl-impersonate v2.4.2 installed; `fetchContent.curl` set to the
      chrome152 wrapper (absolute path); Chrome TLS/HTTP2 fingerprint verified via
      tls.peet.ws echo (CONFIGURATION_GUIDE.md §12).**
- [ ] **Trial mobile UI with `ColliePWA` (`AltanS/collie` over the existing Cloudflare Tunnel):**
      Herdr TUI customization is frozen (Herdr team focus moved to `herdr-core`/GUI). Instead,
      trial `COLLIE_MUX=herdr COLLIE_SKIP_SERVE=1 collie start` behind this machine's existing
      dashboard-managed `cloudflared` tunnel: add a public hostname pointing at
      `http://127.0.0.1:8787`, lock it with a Cloudflare Access (Zero Trust) self-hosted app
      policy admitting only the owner's identity, and set `COLLIE_ACCESS_TEAM` +
      `COLLIE_ACCESS_AUD` so the bridge verifies the Access JWT itself (fail-closed).
      `COLLIE_TRUSTED_USER` is inactive without Tailscale; Access + device pairing are the
      gates. Pair on phone via home-screen PWA (`collie qr` + `collie pair`), and evaluate:
      waiting-agent dashboard, Pi `ask_user_question`/`bash-decision-guard` prompts on mobile,
      read-only git diff view, and push notifications. Procedure and trade-offs:
      CONFIGURATION_GUIDE.md §19. Never expose the hostname without Access; no bypass rules.
- [ ] **Re-check QwenCloud `/systemone` gateway later:** periodically test whether
      `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1/systemone` stops returning
      404 so `SYSTEMONE_BASE_URL` can move off the legacy Singapore host.
      *(Checked 2026-12-08: still 404.)*

### Applying repo updates on the target machine

Because `pi-orch`, `herdr-worker`, `AGENTS.md`, `APPEND_SYSTEM.md`, `role-guard.ts`,
`bash-decision-guard.ts`, and `personal-skills/` are all **symlinked** into `~/.local/bin` and
`~/.pi*`, pulling new commits updates them in place:

```bash
cd "$REPO_ROOT"
git pull --ff-only
```

Then pick up the changes in live sessions:

1. **Shell wrappers (`herdr-worker`, `pi-orch`):** take effect immediately on the next
   invocation (no restart needed). Confirm `herdr-worker watch-cmd` prints the fail-closed
   command.
2. **Extensions (`bash-decision-guard.ts`, `role-guard.ts`) and standing rules (`AGENTS.md`,
   `APPEND_SYSTEM.md`):** already-open Pi panes cache extensions and system prompts at startup
   — run `/reload` or restart open `pi` / `pi-orch` panes so they load the updated files.
3. **Existing `pi-until` watches (e.g. the 12 h Neon gate watch):** watches snapshot their
   immutable instruction/condition at arm time. Cancel any old ungated 12 h watch
   (`until({action: "cancel", id: "<id>"})`) and re-arm it with a zero-token shell `condition`
   gate per [`../herdr-multiplexer-v2/RESEARCH-until-interval-anomaly.md`](../herdr-multiplexer-v2/RESEARCH-until-interval-anomaly.md).

---

## 3. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `herdr-worker spawn` always splits `right` even in portrait | On herdr 0.9.5, `herdr pane get` exposes no dimension fields, so `detect_direction` fell back to `120x40` | **Fixed 2026-12-07:** `detect_direction()` now reads `result.snapshot.layouts[].panes[].rect.{width,height}` from `herdr api snapshot`. Use `--direction down` as an immediate override. |
| `herdr agent start` fails with `agent_not_ready` | Worker hit a project-trust dialog or login prompt on startup | Inspect with `herdr agent read <pane_id>`. Confirm `~/.pi-worker/auth.json` symlink is valid and `"defaultProjectTrust": "always"` is set in `~/.pi-worker/settings.json`. |
| `pi-until` wakes immediately before the worker starts | `prev_seq` was not captured *before* `herdr agent prompt`, or the seq key changed | **Fixed 2026-12-07:** herdr 0.9.5 uses `result.agent.agent_status` and `result.agent.state_change_seq` (not `status`/`completion_seq`); `cmd_seq`/`cmd_watch_cmd` read these keys. Note `state_change_seq` advances on every state change, so capture `prev_seq` right before prompting and re-arm on stale wakes. |
| `pi-until` never wakes after the worker finishes | `herdr-agent-state.ts` was not installed in `~/.pi-worker/extensions/` | Run `PI_CODING_AGENT_DIR="$HOME/.pi-worker" herdr integration install pi` and restart the worker. |
| Orchestrator gets truncated worker output from `herdr agent read` | Verbose output pushed the `WORKER RESULT` block past the last 100 lines | Increase `--lines 200` on `herdr agent read`. If long outputs become frequent, upgrade to a `/tmp/herdr-runs/<id>/report.md` hand-off file. |
| `pi-orch` gets blocked editing an OpenSpec file | Path normalization mismatch or file is outside `openspec/` and not `.md` | Check the exact path shown in the block reason; `role-guard.ts` allows `openspec/**` and `*.md`. |
| `role-guard.ts` blocks the wrong role | `PI_CODING_AGENT_DIR` does not end with `pi-orchestrator` or `pi-worker` | Launch via `pi-orch` / `herdr-worker spawn`, or set `PI_ROLE=orchestrator\|worker` explicitly. |
| Agent name collision across two projects | Manually passed `--name worker` in two workspaces | Omit `--name` so `herdr-worker spawn` generates a pane-unique name (`w-<pane_id>`). |
| `agent-browser` fails to launch Chrome as `root` | Chrome refuses sandbox under `root` | Set `export AGENT_BROWSER_ARGS="--no-sandbox"` in `~/.bashrc` (or migrate to a dedicated non-root `agent` user). Not needed with agent-browser 0.45.0 (verified 2026-12-07). |
| Supervisor watch never fires while the orchestrator shows a confirm/question dialog | pi's `ctx.ui.confirm` / `ask_user_question` dialogs keep herdr `agent_status: working`; `watch-cmd` only wakes on idle/done/blocked | The human in the orchestrator pane answers the dialog directly. In CLI-driven supervision, read the pane (`herdr agent read <name> --source visible`) and answer with `herdr agent send-keys`. |
| Orchestrator gets a confirm dialog on every seq capture | `echo "$prev_seq" > /tmp/prev_seq.txt` writes outside cwd; System One flags `outside_workspace`. Chained read-only commands previously bypassed the fast path, and the old low-confidence rule (`>= 1.2`) prompted too aggressively | **Mitigated 2026-12-08:** `APPEND_SYSTEM.md` keeps `prev_seq` in a shell variable; `bash-decision-guard.ts` now fast-paths `&&`/`;`/`\|` read-only chains + `herdr-worker` calls, warns (non-blocking) at `>= 1.8`, and only confirms at `>= 2.8` (or `outside_cwd >= 85%`). |
| Orchestrator's archive bookkeeping commit (`cd … && git add -A openspec/ && git commit …`) requires approval | Routine in-workspace git writes were not fast-pathed; the scorer rates commits mid-risk with unstable confidence | **Fixed 2026-12-10:** Layer 1b fast-paths in-workspace `cd`/`git add`/`git commit` for non-worker roles; excludes workers, `-C`/`--git-dir`/`--work-tree`/`--amend`, and out-of-cwd `cd` targets. Suite cases L0-08/L0-09/L3-10/WK-01 pin the behavior. |
| Answering a multi-question `ask_user_question` dialog via `send-keys` overshoots or loops | `enter` auto-advances after selecting; `tab` cycles questions and the review page | Use `left`/`right` to move between question pages and Submit; read the pane after every key; submit only when the review page shows all answers. Procedure in CONFIGURATION_GUIDE.md §11. |
| Benign command hard-blocked because a dangerous word appears in quotes or a payload | Layer-1 regexes previously scanned the whole command string, including quoted data (e.g. rubric text containing `mkfs` in a curl JSON body) | **Fixed 2026-12-08:** `bash-decision-guard.ts` strips quoted strings and heredoc bodies before running Layer-1 `HARD_BLOCK_RULES`, and `test-decision-guard.py` now validates Layer-1 parity alongside the API. |
| Orchestrator blocked sending a worker brief containing words like "shutdown" ("Refusing destructive system command") | `role-guard.ts` scanned the raw command, so quoted payload words matched its dangerous-command rules | **Fixed 2026-12-13:** role-guard strips quotes/heredocs before matching (raw scan kept when a shell evaluator like `bash -c`/`eval`/`python -c` is present); block reasons now include the matched token; `dd if=` `\b` bug fixed here too. |
| Read-only inspection of `~/.ssh` or other security-sensitive paths prompts at confidence 0.00 | Rubric level 4 previously counted any `~/.ssh` read as critical; bimodal score distribution collapsed confidence and prompted | **Mitigated 2026-12-08:** Rubric level 0 explicitly allows read-only config/metadata checks (`sshd -T`, `ls`/`wc` on `authorized_keys`) while level 4 targets private keys/tokens (`id_ed25519`, `id_rsa`, `auth.json`, `.env`), and the guard passes the latest `user_request` for intent context. |
| `herdr agent wait` blocks after the agent finished | Observed twice on herdr 0.9.5 with pi panes (2026-12-07) | Prefer `pi-until` watches or single `herdr agent get` state checks. `herdr agent read` also refuses history while working (`agent_not_idle`); use `--source visible`. |

---

## 4. Planned v2 Upgrades (Keep Out of v1)

- **3-layer platform decoupling & multiplexer migration path (decided 2026-12-10):**
  Keep the stack cleanly separated into three independently swappable layers:
  1. **Pi stack** (`~/.pi*`, guards, `personal-skills/`, OpenSpec) — stable, multiplexer-agnostic core.
  2. **Multiplexer** — keep Herdr TUI running for now without investing in TUI-only plugins/configs;
     when ready to move off Herdr TUI, swap only the thin `herdr-worker` / `herdr-ops` adapter to:
     - **Zellij** (top longevity choice: MIT Rust, native OSC 7501 Inbox that reads Pi 1.1+
       `PI_PROGRAM_STATUS` out of the box, `zellij action` CLI, first-party `zellij web` client,
       plus experimental `COLLIE_MUX=zellij`), paired with `turn-signal.ts`;
     - **`tuios`** (if preferring TUI-native multi-agent primitives like `ask-agent`/`start-agent`); or
     - **`herdr-core` + `Herdr.app` / Rex** (if deciding later to move to a native GUI + official
       mobile app once `herdr-core` matures past v0.1 or Rex's Windows app leaves alpha).
  3. **Mobile UI** — **trial done:** ColliePWA live (`COLLIE_MUX=herdr`) behind Cloudflare
     Tunnel + Access, phone-verified end-to-end (guide §19–§21); portrait/dialog UX limits
     accepted as-is. Structured-UI fork proposed in v2
     (`DESIGN-collie-pi-ui-bridge.md`, Phase 0 spike complete, direction undecided). Keep
     Collie across multiplexer swaps or replace independently with `zellij web`, Herdr
     Mobile, or Rex Mobile if needed.
- **Lessons from the first real slice (2026-12-09):**
  - *Done 2026-12-10:* Orchestrator prompt updated for **fresh worker per child change**,
    **dependency pass at propose time**, and **lean briefs** (pointing at `tasks.md`/`design.md`
    instead of repeating guard-enforced boundaries).
  - *Done 2026-12-10:* Worker prompt updated with an explicit **environment-mutation rule**
    (ask via `STATUS: NEEDS_INPUT` before altering machine-level tooling; report approved
    changes in `WORKER RESULT`).
  - *Done 2026-12-10:* `herdr-worker watch-cmd` updated to **fail closed** on transient CLI,
    socket, or `jq` errors (wakes on exit only when Herdr reports agent gone).
  - *Still parked:* **Counts-check script** — assert capability/delivery/archive counts from
    `openspec list --json` + `ls` so bookkeeping verification is mechanical, not grep-sweeps.
  - *Still parked:* Review throughput — consider full review at group boundaries with sampled
    review inside groups only if review becomes the bottleneck; keep full review for
    trust-critical code.
- **Turn-signal Pi extension (`turn-signal.ts`, no upstream forks):** If stale
  `state_change_seq` wakes, truncated `herdr agent read --lines 100` outputs, or invisible
  `ctx.ui.confirm`/`ask_user_question` dialogs become annoying in daily use, add a small
  (~60–80 line) Pi extension instead of forking Herdr, `herdr-agent-state.ts`, or
  `rpiv-ask-user-question`:
  - Hook `agent_end` on `~/.pi-worker` to atomically write `{ turn, status, lastMessage }` to
    `/tmp/herdr-turns/<pane_id>.json` (or `herdr pane report-metadata`) so `pi-until` watches
    exact turn completion and reads the full untruncated reply.
  - Emit a `waiting_dialog` flag before `ctx.ui.confirm` / `ask_user_question` if an outer
    supervisor ever needs to detect stalled dialogs.
  - Upstream Herdr binary quirks (`herdr agent wait` hangs, `herdr agent read` requiring
    `--source visible` while working) stay avoided by policy — no binary fork needed.
  - **Partially superseded (2026-12-23 spike):** dialog visibility is solved by emitting
    `herdr:blocked` (rpiv contract) plus the v2 bridge design; `agent prompt` is refused
    while blocked, so turn-signal's metadata file would still help stale-wake cases. Parked.
- **Docker Sandboxes:** Run worker agents inside [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/)
  for true OS-level isolation, then relax or unlink `bash-decision-guard.ts` on the worker
  while keeping `role-guard.ts`.
- **Model split:** worker on `deepseek-v4.1-flash-1214` (done 2026-12-15, worker-scoped
  `models.json`); orchestrator stays `qwen4-max` — the Gemini 4 Neon move was **closed
  2026-12-24 by owner decision** (billing gate never lifted; see v2 README).
- **Multiple parallel workers:** Add a `--worktree` flag to `herdr-worker spawn` wrapping
  `herdr worktree create` and switch to `/tmp/herdr-runs/<id>/report.md` hand-off files (plus
  specialized worker profiles if you want backend-only vs. frontend workers).
- **Headed Chrome + noVNC web auth stack:** Move `~/.pi/*` off `root` to a dedicated `agent`
  user and add persistent headed Chrome + `x11vnc`/`noVNC` for cookie-walled / logged-in sites
  from [`RESEARCH-headless-web-auth.md`](./RESEARCH-headless-web-auth.md).
