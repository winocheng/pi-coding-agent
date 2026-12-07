#!/usr/bin/env bash
# launch-orch.sh — create a Herdr workspace for a project and start a Pi orchestrator
# (`~/.pi-orchestrator`) inside its root pane without stealing focus.
#
# Usage:
#   scripts/launch-orch.sh <project-dir> [--name <agent-name>] [--label <ws-label>] [--model <model>]
#
# Output (JSON):
#   {"name": "...", "pane_id": "...", "workspace_id": "...", "cwd": "...", "agent_dir": "..."}

set -euo pipefail

ORCH_AGENT_DIR="${PI_ORCHESTRATOR_AGENT_DIR:-$HOME/.pi-orchestrator}"

die() {
  echo "launch-orch: $*" >&2
  exit 1
}

usage() {
  cat >&2 <<'USAGE'
Usage:
  launch-orch.sh <project-dir> [--name <agent-name>] [--label <ws-label>] [--model <model>]
USAGE
  exit 2
}

command -v herdr >/dev/null 2>&1 || die "required command not found: herdr"
command -v jq    >/dev/null 2>&1 || die "required command not found: jq"

[[ $# -ge 1 ]] || usage
PROJECT_DIR="$1"
shift

NAME=""
LABEL=""
MODEL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name)  NAME="${2:-}"; shift 2 ;;
    --label) LABEL="${2:-}"; shift 2 ;;
    --model) MODEL="${2:-}"; shift 2 ;;
    -h|--help) usage ;;
    *) die "unknown option: $1" ;;
  esac
done

[[ -d "$PROJECT_DIR" ]] || die "project directory does not exist: $PROJECT_DIR"
PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd)"
[[ -d "$ORCH_AGENT_DIR" ]] || die "orchestrator agent dir not found: $ORCH_AGENT_DIR"

BASE_NAME="$(basename "$PROJECT_DIR")"
if [[ -z "$LABEL" ]]; then
  LABEL="$BASE_NAME"
fi

# Build a valid Herdr agent name: [a-z][a-z0-9_-]{0,31}
if [[ -z "$NAME" ]]; then
  slug="$(printf '%s' "$BASE_NAME" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9_-]/-/g; s/^-*//; s/-*$//')"
  [[ -n "$slug" ]] || slug="project"
  NAME="orch-${slug}"
  NAME="${NAME:0:32}"
fi

created="$(herdr workspace create --cwd "$PROJECT_DIR" --label "$LABEL" --no-focus)"
pane_id="$(printf '%s' "$created" | jq -r '.result.root_pane.pane_id // empty')"
ws_id="$(printf '%s' "$created" | jq -r '.result.workspace.workspace_id // .result.workspace.id // empty')"
[[ -n "$pane_id" ]] || die "failed to parse root pane_id from: $created"

pi_args=(--agent-dir "$ORCH_AGENT_DIR")
if [[ -n "$MODEL" ]]; then
  pi_args+=(--model "$MODEL")
fi

if ! herdr agent start "$NAME" --kind pi --pane "$pane_id" -- "${pi_args[@]}" >/dev/null; then
  echo "launch-orch: agent start failed (workspace pane $pane_id kept open for inspection)" >&2
  exit 1
fi

jq -n \
  --arg name "$NAME" \
  --arg pane_id "$pane_id" \
  --arg workspace_id "$ws_id" \
  --arg cwd "$PROJECT_DIR" \
  --arg agent_dir "$ORCH_AGENT_DIR" \
  '{name: $name, pane_id: $pane_id, workspace_id: $workspace_id, cwd: $cwd, agent_dir: $agent_dir}'
