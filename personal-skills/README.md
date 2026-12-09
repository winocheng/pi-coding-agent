# Shared Personal Skills

Personal-scope skills shared across setups live here at the repository root (outside
`.pi/skills/`, so Pi does **not** auto-discover them as project skills and they never collide
with `~/.pi/agent/skills/`).

Each setup assembles the skills it needs into `~/.pi/agent/skills/` using
[`install-skills.sh`](./install-skills.sh).

## Skill catalog

| Skill | Bundles | Purpose |
|---|---|---|
| [asd-ste100](asd-ste100/SKILL.md) | `pi-single-agent`, `herdr-multiplexer` | Writing standard for human-facing docs: short sentences, active voice, preserved facts and literals |
| [frontend-visual-loop](frontend-visual-loop/SKILL.md) | `pi-single-agent`, `herdr-multiplexer` | Browser screenshots + console/error checks during frontend work via `agent-browser` |
| [pi-extension-authoring](pi-extension-authoring/SKILL.md) | `pi-single-agent`, `herdr-multiplexer` | Designing, writing, debugging, and packaging TypeScript extensions for Pi |
| [single-file-html-guide](single-file-html-guide/SKILL.md) | `pi-single-agent`, `herdr-multiplexer` | Building one self-contained offline HTML guide, runbook, or dashboard |
| [herdr-ops](herdr-ops/SKILL.md) | `herdr-multiplexer` | Opening Herdr workspaces/tabs, inspecting panes and agent states, and launching `pi-orch` safely |
| [grill-me](grill-me/SKILL.md) | `herdr-multiplexer` | Stress-testing requirements and design choices with focused questions before proposing an OpenSpec change |
| [code-review](code-review/SKILL.md) | `herdr-multiplexer` | Spec-aware review of diffs against `openspec/` specs, `DESIGN.md` invariants, and observed checks |

## Assemble and install for a setup

Run from the repository root:

```bash
chmod +x personal-skills/install-skills.sh

# Home server (herdr + pi multiplexer: all 7 skills)
./personal-skills/install-skills.sh herdr-multiplexer --clean

# Work machine (single-agent setup: 4 general skills)
./personal-skills/install-skills.sh pi-single-agent --clean
```

Options:
- `--target <dir>` — install into a custom skills directory instead of `~/.pi/agent/skills`
- `--clean` — remove dangling symlinks in the target directory that previously pointed into this repo (useful when migrating from the old `setups/pi-single-agent/personal-skills/` path)
- `--dry-run` — preview planned links without changing anything

Verify that Pi sees the installed skills with no collision warnings:

```bash
pi -p "List the exact names of every Agent Skill you currently have available, names only."
```
