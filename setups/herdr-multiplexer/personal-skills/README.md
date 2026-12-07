# Personal Skills (Herdr Multiplexer)

Personal-scope skills tracked for the `herdr-multiplexer` setup. Symlink them into
`~/.pi/agent/skills/` on the target machine; `~/.pi-orchestrator/skills` and
`~/.pi-worker/skills` inherit them via symlink.

## Contents

| Skill | Primary Role | Purpose |
|---|---|---|
| [herdr-ops](herdr-ops/SKILL.md) | General `pi` | Open Herdr workspaces/tabs, inspect panes and agent states, and launch `pi-orch` safely |
| [grill-me](grill-me/SKILL.md) | Orchestrator & General `pi` | Stress-test requirements and design choices with focused questions before `/opsx-propose` |
| [code-review](code-review/SKILL.md) | Orchestrator & General `pi` | Spec-aware review of diffs against `openspec/` specs, `DESIGN.md` invariants, and observed checks |

## Install

Run from `setups/herdr-multiplexer/` on the target machine:

```bash
mkdir -p ~/.pi/agent/skills
for skill in herdr-ops grill-me code-review; do
  ln -sfn "$PWD/personal-skills/$skill" "$HOME/.pi/agent/skills/$skill"
done
```
