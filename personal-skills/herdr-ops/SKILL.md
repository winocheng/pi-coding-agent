---
name: herdr-ops
description: Drive the Herdr terminal multiplexer CLI to create workspaces, split panes, inspect running agents, and launch `pi-orch` orchestrator sessions. Use whenever the user asks to open a Herdr workspace or tab, spin up an orchestrator for another project, inspect what other panes or agents are doing, read another agent's output, or run `herdr` CLI commands. Do NOT use for ordinary shell commands or background builds that do not involve Herdr.
compatibility: Requires `herdr` and `jq` on PATH inside a running Herdr server environment.
---

# Herdr Operations

Use Herdr as the terminal and agent multiplexer layer. The managed `herdr-agent-state.ts`
extension only reports session status to Herdr; it does not expose layout or agent control
tools. Drive Herdr through the `herdr` CLI with `bash`.

## Safety rules

- **Never run `herdr server stop`** from inside a live session — it terminates every pane,
  including your own.
- **Never close panes you did not create** unless the user explicitly names the pane to close.
- **Always pass `--no-focus`** on `workspace create`, `tab create`, and `pane split` so you do
  not yank the user's active view away.
- **Parse JSON IDs with `jq`** from creation commands; never guess pane IDs.
- **Keep agent names server-unique** and valid (`[a-z][a-z0-9_-]{0,31}`), e.g., `orch-deepgm`
  or `w-w1-p2`.

## Common workflows

### 1. Spin up an orchestrator (`pi-orch`) for a project

Use the bundled helper script `scripts/launch-orch.sh` (relative to this skill directory)
whenever the user asks to start a project session or open an orchestrator in another directory:

```bash
scripts/launch-orch.sh "/workspace/project-name"
# Optional overrides:
# scripts/launch-orch.sh "/workspace/project-name" --name orch-proj --label proj --model <model>
```

It validates the project directory and `~/.pi-orchestrator`, creates the workspace with
`--no-focus`, builds a valid server-unique agent name (`orch-<slug>`), starts `pi`, and prints
JSON `{name, pane_id, workspace_id, cwd, agent_dir}`.

If `launch-orch.sh` fails with `agent_not_ready`, the new pane stays open for inspection —
check it with `herdr agent read "$pane_id"` before retrying.

### 2. Inspect running workspaces, panes, and agents

```bash
herdr agent list
herdr agent get <name-or-pane>
herdr agent read <name-or-pane> --lines 100
# While an agent is `working`, `agent read` returns `agent_not_idle`; use `--source visible`:
herdr agent read <name-or-pane> --source visible --lines 100
```

- `idle` and `done` both mean ready for input.
- `blocked` means an interactive prompt or approval dialog is on screen — read the pane before
  sending keys or alerting the user. Note: Pi's `ctx.ui.confirm` / `ask_user_question` dialogs
  keep `agent_status: working`, so inspect with `--source visible` if a pane seems stalled.
- `unknown` means an agent is present without a confident lifecycle classification; do not treat
  it as completed work.

### 3. Send prompts or keys to a live agent

- Submit a prompt: `herdr agent prompt <name> "<message>"` (refuses a `blocked` agent).
- Send interactive keys only after reading the screen: `herdr agent send-keys <name> enter`.
- Prefer non-blocking `pi-until` watches or single `herdr agent get` checks over `herdr agent
  wait` (which can hang past completion on herdr 0.9.5).

### 4. Clean up panes you created

```bash
herdr pane close <pane-id>
```
