# Pi Single-Agent Setup (Archived)

This folder records one working setup: the **Pi coding agent as a single agent**, with **Alibaba
Cloud (Qwen) models** through DashScope, on **WSL2 (Ubuntu 24.04) on a Windows host**.

> **Status: archived.** The machine is moving to an agent multiplexer setup with herdr. The new
> record lives at [`../herdr-multiplexer/`](../herdr-multiplexer/README.md). This record stays as the
> reference and example. Its guides describe the machine state at the time of writing; later changes
> are noted in the guide's changelog footers.

The configuration guide sets up:

- The Pi CLI and its bundled Node.js under WSL2
- Alibaba Cloud model access through the `pi-alibaba-models` fork
- Web search with Exa (`pi-web-access`) and the ask-user-question extension
- Browser screenshots the model can see (`agent-browser` and `pi-agent-browser-native`)
- Project skills under `.pi/skills/` and personal skills under [`personal-skills/`](./personal-skills/README.md)
- OpenSpec for spec-driven planning

Read [`CONFIGURATION_GUIDE.md`](./CONFIGURATION_GUIDE.md) for the full setup. To start a new
project from scratch, use the orchestrator's `openspec-greenfield` skill; its full guide moved
to
[`umbrella-roadmap-pattern.md`](../herdr-multiplexer/files/orchestrator/skills/openspec-greenfield/references/umbrella-roadmap-pattern.md)
(2026-12-10).

## Skill locations after the repo refactor

The repo now holds multiple setup records under `setups/`. Three skills from this setup moved from
project scope to personal (global) scope. They are tracked in [`personal-skills/`](./personal-skills/README.md)
and symlinked into `~/.pi/agent/skills/`:

- `pi-extension-authoring`
- `single-file-html-guide`
- `asd-ste100` (moved 2026-12-06 so the global constitution can reference it everywhere)

The repo root `.pi/skills/` keeps only the skills that maintain the setup repo itself
(`pi-skill-authoring` and the generated OpenSpec skills). See the [root README](../../README.md#skill-scopes)
for the scope policy.

This folder also holds [`AGENTS.md`](./AGENTS.md), the global constitution symlinked to
`~/.pi/agent/AGENTS.md`: standing rules for web research, browser verification, and human-facing
writing. It applies the findings of [`RESEARCH-tool-triggering.md`](./RESEARCH-tool-triggering.md).
