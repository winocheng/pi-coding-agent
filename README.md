# Coding Agent Setup Records

This repository records coding agent setups on this machine: **WSL2 (Ubuntu 24.04) on a Windows
host**. Each setup gets one folder under [`setups/`](./setups). A folder holds the guides, config
notes, and skills for one working setup. It is a personal reference, not official documentation.

## Setups

| Setup | Status | Record |
|---|---|---|
| [pi-single-agent](./setups/pi-single-agent/README.md) | Archived. Superseded by the herdr multiplexer setup | Full configuration guide (Pi CLI, Alibaba/Qwen models, Exa search, browser visual loop, OpenSpec) and a greenfield guide |
| [herdr-multiplexer](./setups/herdr-multiplexer/README.md) | In progress. Recorded from scratch | Agent multiplexer setup with herdr |
| [herdr-multiplexer-v2](./setups/herdr-multiplexer-v2/README.md) | Complete. Continuation of v1 | Gemini Vertex credentials via OpenTofu (verified); Neon orchestrator move deferred — upstream billing gate |

## Repository layout

```text
.
├── README.md                  # this index
├── .pi/                       # live workspace config for THIS repo (see below)
│   ├── skills/                # repo-maintenance skills + generated OpenSpec skills
│   └── prompts/               # generated OpenSpec prompt templates
├── openspec/                  # OpenSpec scaffold for changes to THIS repo
├── personal-skills/           # shared personal-scope skills + install-skills.sh assembler
└── setups/
    ├── pi-single-agent/       # archived setup record
    │   ├── README.md          # setup overview
    │   ├── AGENTS.md          # global constitution, symlinked to ~/.pi/agent/AGENTS.md
    │   ├── CONFIGURATION_GUIDE.md
    │   └── GREENFIELD_GUIDE.md
    ├── herdr-multiplexer/     # new setup record, built from scratch
    └── herdr-multiplexer-v2/  # v2 continuation: Gemini 4 Neon credentials (terraform/ + guide)
```

The root `.pi/` and `openspec/` are workspace tooling. They help maintain this repository and any
setup record in it. They are not part of one setup record. Each setup folder documents the machine
state of its time; the root tooling serves the repo as it is now.

## Skill scopes

Pi loads skills from two places. Pick the scope by where the skill must work.

| Scope | Location | Loads in | Use for |
|---|---|---|---|
| Project | `.pi/skills/` at the repo root | This repo only | Skills that maintain this repository |
| Personal (global) | `~/.pi/agent/skills/` | Every project | General workflows that follow you into any repo |

Do not keep the same skill name in both scopes. Pi keeps the first-discovered copy and warns on
every start.

### Project skills (root `.pi/skills/`)

Only skills required to maintain this setup repo live here:

| Skill | Purpose |
|---|---|
| `pi-skill-authoring` | Authoring and validation of the skills tracked in this repo |
| `openspec-*` (six, generated) | Spec-driven planning for repo changes. `openspec init`/`update` recreates them; they are gitignored |

### Personal skills (global)

Personal skills are decoupled from individual setups and tracked at the repo root under
[`personal-skills/`](./personal-skills/README.md). Pi does not auto-discover skills from
`personal-skills/`; instead, [`personal-skills/install-skills.sh`](./personal-skills/install-skills.sh)
assembles and symlinks the right bundle into `~/.pi/agent/skills/` for each setup:

| Skill | Setups | Purpose |
|---|---|---|
| `frontend-visual-loop` | `pi-single-agent`, `herdr-multiplexer` | Browser screenshots the model can see during frontend work |
| `pi-extension-authoring` | `pi-single-agent`, `herdr-multiplexer` | Designing, writing, and debugging Pi extensions |
| `single-file-html-guide` | `pi-single-agent`, `herdr-multiplexer` | Building one self-contained offline HTML guide |
| `asd-ste100` | `pi-single-agent`, `herdr-multiplexer` | Writing standard for human-facing docs: short sentences, active voice, preserved literals |
| `herdr-ops` | `herdr-multiplexer` | Opening Herdr workspaces/tabs, inspecting panes/agents, and launching `pi-orch` safely |
| `grill-me` | `herdr-multiplexer` | Stress-testing requirements and design choices before proposing an OpenSpec change |
| `code-review` | `herdr-multiplexer` | Spec-aware review of diffs against `openspec/` specs and `DESIGN.md` invariants |

To assemble and install the personal skills for a setup, run from the repository root:

```bash
./personal-skills/install-skills.sh herdr-multiplexer --clean
# or for the archived single-agent machine:
./personal-skills/install-skills.sh pi-single-agent --clean
```

To make a skill project-scoped instead, copy it into that project's `.pi/skills/`. Do not also link
it globally. See [`personal-skills/README.md`](./personal-skills/README.md) for options (`--target`,
`--dry-run`, `--clean`).

## Standing rules (global constitution)

[`setups/pi-single-agent/AGENTS.md`](./setups/pi-single-agent/AGENTS.md) is symlinked to
`~/.pi/agent/AGENTS.md`, so it loads in every session on this machine. It holds short standing
rules — web research first, browser verification for UI work, `asd-ste100` for human-facing
writing, act and verify — and names the skills that carry the procedures. Rationale and evidence:
[`RESEARCH-tool-triggering.md`](./setups/pi-single-agent/RESEARCH-tool-triggering.md). Edit the
tracked file; the symlink picks changes up on the next session.

## Add a new setup record

1. Create `setups/<name>/`.
2. Add a `README.md` with the setup's status, environment, and scope.
3. Write the configuration guide from scratch as you build the setup. Record only verified steps.
4. Add any new personal-scope skills to the shared [`personal-skills/`](./personal-skills/README.md)
   folder and register the setup's skill bundle in [`personal-skills/install-skills.sh`](./personal-skills/install-skills.sh).
5. Add the setup to the [Setups](#setups) table above.
6. When a newer setup replaces an old one, mark the old record **Archived** in the table and in its
   README. Do not delete it.
