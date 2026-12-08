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
| `CONFIGURATION_GUIDE.md` | Full setup guide, written step by step as the setup is built | Verified through sections 0–11 (steps 1–8 + 43/43 guard calibration + interactive smoke tests) |
| `RESEARCH-orchestrator-workers.md` | Research: role-separated toolsets for orchestrator + worker pi agents under herdr | Done (2026-12-06); applied in v1 design |
| `RESEARCH-headless-web-auth.md` | Research: cookie walls, logins, CAPTCHA/2FA, and human intervention on the headless server | Done (2026-12-06); deferred to v2 |
| `DESIGN-orchestrator-worker-v1.md` | Concrete v1 design, step-by-step setup runbook, and troubleshooting guide (3 profiles: `pi` general + `pi-orch` OpenSpec orchestrator + `~/.pi-worker`) | Executed and verified on target (2026-12-07); guard refinements applied (2026-12-08) |
| `files/` | Deployable v1 artifacts: `pi-orch` & `herdr-worker` scripts, OpenSpec role `APPEND_SYSTEM.md` prompts, `role-guard.ts`, `bash-decision-guard.ts`, and `test-decision-guard.py` | Verified on target; guard updated 2026-12-08 (WARN/CONFIRM bands + quote-aware Layer 1) |
| [`../../personal-skills/`](../../personal-skills/README.md) | Shared personal-scope skills assembled via `install-skills.sh herdr-multiplexer` (7 skills) | Verified on target; all 7 skills passed `validate_skill.py` |

## Recording checklist

- [x] Define the scope: 3 profiles (`pi` general, `pi-orch` OpenSpec orchestrator, `~/.pi-worker`
      single-task implementer) sharing `~/.pi/agent` auth, `AGENTS.md`, and `personal-skills/`.
- [x] Record the target machine's environment (guide step 0) and verify each prerequisite.
      (Debian 12 / NucBox M6, Node v24.19.0 / npm 11.17.0, pi 1.8.0, herdr 0.9.5, jq, openspec,
      agent-browser all verified.)
- [x] Write installation and configuration steps in `CONFIGURATION_GUIDE.md` as they are run.
      (Sections 0–11 verified, including 43/43 decision-guard calibration and smoke tests 8.4–8.5.)
- [x] Record skill scopes: shared personal skills decoupled to repo-root `personal-skills/` with
      `install-skills.sh`; global `AGENTS.md` constitution and role `APPEND_SYSTEM.md` linked.
- [x] Record troubleshooting notes from observed behaviour (herdr 0.9.5 schema, System One
      gateway, approval friction, `send-keys` dialog navigation, stale wakes).
- [ ] Run a full OpenSpec greenfield slice on a real project and configure the per-role model split.
- [ ] When this setup replaces the old one in daily use, confirm the archived record is marked
      **Archived** in the root README table.
