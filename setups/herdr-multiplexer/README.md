# Herdr Agent Multiplexer Setup (In Progress)

This folder records the next setup: an **agent multiplexer with herdr**, on the same machine
(**WSL2 (Ubuntu 24.04) on a Windows host**). It replaces the single-agent Pi setup, which stays
archived at [`../pi-single-agent/`](../pi-single-agent/README.md) as the reference and example.

> **Status: recording from scratch.** Nothing here is verified yet. Write each step into the guide
> only after you run it on this machine. Do not copy claims from the archived guide; the multiplexer
> setup may change model access, tooling, and skill layout.

## Planned contents

| File | Purpose | State |
|---|---|---|
| `README.md` | Setup overview and status (this file) | Started |
| `CONFIGURATION_GUIDE.md` | Full setup guide, written step by step as the setup is built | Not started |
| `personal-skills/` | Personal-scope skills for this setup, symlinked into `~/.pi/agent/skills/` | Not started |

## Recording checklist

- [ ] Define the scope: what herdr multiplexes, which agents/models run under it, and what stays
      from the single-agent setup (if anything).
- [ ] Record the environment prerequisites and verify each one.
- [ ] Write installation and configuration steps in `CONFIGURATION_GUIDE.md` as they are run.
- [ ] Record skill scopes: which skills are project-level, which are personal (global), and where
      each is tracked. Follow the [root README scope policy](../../README.md#skill-scopes).
- [ ] Record update/uninstall and troubleshooting notes from observed behaviour.
- [ ] When this setup replaces the old one in daily use, confirm the archived record is marked
      **Archived** in the root README table.
