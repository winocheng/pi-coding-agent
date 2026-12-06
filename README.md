# Coding Agent Setup Records

This repository records coding agent setups on this machine: **WSL2 (Ubuntu 24.04) on a Windows
host**. Each setup gets one folder under [`setups/`](./setups). A folder holds the guides, config
notes, and skills for one working setup. It is a personal reference, not official documentation.

## Setups

| Setup | Status | Record |
|---|---|---|
| [pi-single-agent](./setups/pi-single-agent/README.md) | Archived. Superseded by the herdr multiplexer setup | Full configuration guide (Pi CLI, Alibaba/Qwen models, Exa search, browser visual loop, OpenSpec) and a greenfield guide |
| [herdr-multiplexer](./setups/herdr-multiplexer/README.md) | In progress. Recorded from scratch | Agent multiplexer setup with herdr |

## Repository layout

```text
.
├── README.md                  # this index
├── .pi/                       # live workspace config for THIS repo (see below)
│   ├── skills/                # repo-maintenance skills + generated OpenSpec skills
│   └── prompts/               # generated OpenSpec prompt templates
├── openspec/                  # OpenSpec scaffold for changes to THIS repo
└── setups/
    ├── pi-single-agent/       # archived setup record
    │   ├── README.md          # setup overview
    │   ├── CONFIGURATION_GUIDE.md
    │   ├── GREENFIELD_GUIDE.md
    │   └── personal-skills/   # personal-scope skills, symlinked into ~/.pi/agent/skills/
    └── herdr-multiplexer/     # new setup record, built from scratch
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
| `asd-ste100` | Writing standard for the guides and READMEs: short sentences, active voice, preserved literals |
| `pi-skill-authoring` | Authoring and validation of the skills tracked in this repo |
| `openspec-*` (six, generated) | Spec-driven planning for repo changes. `openspec init`/`update` recreates them; they are gitignored |

### Personal skills (global)

Personal skills are tracked under a setup's `personal-skills/` folder and symlinked into
`~/.pi/agent/skills/`. The repo stays the single source of truth; the symlink makes the skill global.
Current personal skills (from the [pi-single-agent](./setups/pi-single-agent/personal-skills/README.md)
record):

| Skill | Purpose |
|---|---|
| `frontend-visual-loop` | Browser screenshots the model can see during frontend work |
| `pi-extension-authoring` | Designing, writing, and debugging Pi extensions |
| `single-file-html-guide` | Building one self-contained offline HTML guide |

To install a personal skill from a setup record, run from the setup folder (the parent of
`personal-skills/`):

```bash
mkdir -p ~/.pi/agent/skills
ln -s "$PWD/personal-skills/<name>" ~/.pi/agent/skills/<name>
```

To make a skill project-scoped instead, copy it into that project's `.pi/skills/`. Do not also link
it globally. See each setup's guide for its full skill notes.

## Add a new setup record

1. Create `setups/<name>/`.
2. Add a `README.md` with the setup's status, environment, and scope.
3. Write the configuration guide from scratch as you build the setup. Record only verified steps.
4. Track any personal-scope skills under `setups/<name>/personal-skills/` and symlink them into
   `~/.pi/agent/skills/`.
5. Add the setup to the [Setups](#setups) table above.
6. When a newer setup replaces an old one, mark the old record **Archived** in the table and in its
   README. Do not delete it.
