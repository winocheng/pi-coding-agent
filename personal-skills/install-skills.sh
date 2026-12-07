#!/usr/bin/env bash
# install-skills.sh — assemble and symlink personal skills for a chosen setup.
#
# Usage:
#   ./personal-skills/install-skills.sh <setup> [--target <dir>] [--clean] [--dry-run]
#
# Setups:
#   pi-single-agent     4 general skills (asd-ste100, frontend-visual-loop,
#                       pi-extension-authoring, single-file-html-guide)
#   herdr-multiplexer   all 7 skills (the 4 general skills + herdr-ops, grill-me, code-review)
#   all                 every skill directory under personal-skills/
#
# Options:
#   --target <dir>      Destination skills dir (default: "$HOME/.pi/agent/skills")
#   --clean             Remove broken symlinks in <target> that pointed into this repo
#   --dry-run           Print planned actions without modifying the filesystem

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

BASE_SKILLS=(
  asd-ste100
  frontend-visual-loop
  pi-extension-authoring
  single-file-html-guide
)

HERDR_EXTRA_SKILLS=(
  herdr-ops
  grill-me
  code-review
)

usage() {
  cat >&2 <<'USAGE'
Usage:
  ./personal-skills/install-skills.sh <pi-single-agent|herdr-multiplexer|all> [--target <dir>] [--clean] [--dry-run]
USAGE
  exit 2
}

[[ $# -ge 1 ]] || usage
SETUP="$1"
shift

TARGET_DIR="$HOME/.pi/agent/skills"
CLEAN=0
DRY_RUN=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)  TARGET_DIR="${2:-}"; shift 2 ;;
    --clean)   CLEAN=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage ;;
    *) echo "install-skills: unknown option: $1" >&2; usage ;;
  esac
done

SKILLS=()
case "$SETUP" in
  pi-single-agent)
    SKILLS=("${BASE_SKILLS[@]}")
    ;;
  herdr-multiplexer)
    SKILLS=("${BASE_SKILLS[@]}" "${HERDR_EXTRA_SKILLS[@]}")
    ;;
  all)
    for d in "$SCRIPT_DIR"/*/; do
      [[ -f "${d}SKILL.md" ]] && SKILLS+=("$(basename "$d")")
    done
    ;;
  *)
    echo "install-skills: unknown setup '$SETUP'" >&2
    usage
    ;;
esac

if [[ $DRY_RUN -eq 0 ]]; then
  mkdir -p "$TARGET_DIR"
else
  echo "[dry-run] mkdir -p $TARGET_DIR"
fi

if [[ $CLEAN -eq 1 && -d "$TARGET_DIR" ]]; then
  for entry in "$TARGET_DIR"/*; do
    [[ -L "$entry" ]] || continue
    if [[ ! -e "$entry" ]]; then
      link_target="$(readlink "$entry" || true)"
      if [[ "$link_target" == *"$REPO_ROOT"* ]]; then
        if [[ $DRY_RUN -eq 1 ]]; then
          echo "[dry-run] rm dangling symlink $entry -> $link_target"
        else
          rm "$entry"
          echo "removed dangling symlink: $entry -> $link_target"
        fi
      fi
    fi
  done
fi

for skill in "${SKILLS[@]}"; do
  src="$SCRIPT_DIR/$skill"
  dst="$TARGET_DIR/$skill"
  if [[ ! -f "$src/SKILL.md" ]]; then
    echo "install-skills: missing SKILL.md at $src" >&2
    exit 1
  fi
  if [[ $DRY_RUN -eq 1 ]]; then
    echo "[dry-run] ln -sfn $src $dst"
  else
    ln -sfn "$src" "$dst"
    echo "linked: $dst -> $src"
  fi
done

echo "Done ($SETUP: ${#SKILLS[@]} skills in $TARGET_DIR)."
