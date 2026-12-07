# Herdr Agent Multiplexer Setup (In Progress)

This folder records the next setup: an **agent multiplexer with herdr** plus the Pi coding agent.
The setup runs on a **different machine** from the one hosting this repository; steps are recorded
as executed there. It replaces the single-agent Pi setup, which stays archived at
[`../pi-single-agent/`](../pi-single-agent/README.md) as the reference and example.

> **Status: recording from scratch.** Outputs marked *pending* in the guide were not yet reported
> from the target machine. Write each step into the guide as it is run there. Do not copy claims
> from the archived guide; the multiplexer setup may change model access, tooling, and skill layout.
>
> **Recording convention:** the guide's main line is herdr + pi multiplexing. Keep supporting steps
> (git, auth, generic tooling) compact: commands, target-specific caveats, and a verify list — not
> full tutorials.

## Planned contents

| File | Purpose | State |
|---|---|---|
| `README.md` | Setup overview and status (this file) | Started |
| `CONFIGURATION_GUIDE.md` | Full setup guide, written step by step as the setup is built | In progress — steps 0–3 recorded and verified on the target |
| `RESEARCH-orchestrator-workers.md` | Research: role-separated toolsets for orchestrator + worker pi agents under herdr | Done (2026-12-06); proposals not yet applied |
| `RESEARCH-headless-web-auth.md` | Research: cookie walls, logins, CAPTCHA/2FA, and human intervention on the headless server | Done (2026-12-06); proposals not yet applied |
| `DESIGN-orchestrator-worker-v1.md` | Concrete v1 design, step-by-step setup runbook, and troubleshooting guide (3 profiles: `pi` general + `pi-orch` OpenSpec orchestrator + `~/.pi-worker`) | Drafted (2026-12-07); not yet executed on target |
| `files/` | Deployable v1 artifacts: `pi-orch` & `herdr-worker` scripts, OpenSpec role `APPEND_SYSTEM.md` prompts, `role-guard.ts`, and `bash-decision-guard.ts` | Drafted (2026-12-07); extensions passed static preflight |
| [`../../personal-skills/`](../../personal-skills/README.md) | Shared personal-scope skills assembled via `install-skills.sh herdr-multiplexer` (7 skills) | Ready (2026-12-07); all 7 skills passed `validate_skill.py` |

## Recording checklist

- [ ] Define the scope: what herdr multiplexes, which agents/models run under it, and what stays
      from the single-agent setup (if anything).
- [x] Record the target machine's environment (guide step 0) and verify each prerequisite.
      (Debian 12 / NucBox M6, Node v24.19.0 / npm 11.17.0, pi install path all verified.)
- [x] Write installation and configuration steps in `CONFIGURATION_GUIDE.md` as they are run.
      (Ongoing — step 1 recorded; keep ticking as steps land.)
- [ ] Record skill scopes: which skills are project-level, which are personal (global), and where
      each is tracked. Follow the [root README scope policy](../../README.md#skill-scopes).
      Carry the tool-triggering fixes into role prompts — see
      [`../pi-single-agent/RESEARCH-tool-triggering.md`](../pi-single-agent/RESEARCH-tool-triggering.md) §8.
- [ ] Record update/uninstall and troubleshooting notes from observed behaviour.
- [ ] When this setup replaces the old one in daily use, confirm the archived record is marked
      **Archived** in the root README table.
