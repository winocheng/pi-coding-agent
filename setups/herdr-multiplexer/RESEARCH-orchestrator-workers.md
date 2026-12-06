# Research: Orchestrator + Workers with herdr and pi

**Date:** 2026-12-06 · **Question:** both orchestrator and workers are pi agents — should they run
the same toolset, and how can they differ? · **Status:** research, not yet applied to the target.

Pi facts below were read from the **pi 1.8.0 docs** (the exact version on the target machine).
herdr facts come from herdr.dev docs (herdr 0.9.5 era). Community projects are linked, not tested.

---

## TL;DR

- **No, do not give them the same toolset.** The community consensus is a lean orchestrator that
  plans, delegates, and reviews — and tool-rich workers that implement.
- **"Both are pi" is not a problem.** Pi resolves its config **per process**: agent directory,
  project `.pi/`, and CLI flags. Each herdr pane runs its own pi process, so each role can load a
  different extension/skill/tool set. Nothing is shared unless you choose to share it.
- **Recommended pattern:** one shared global agent dir for common extensions + per-role
  differences via project `.pi/settings.json`, `.pi/APPEND_SYSTEM.md`, and per-launch flags.
  Use separate `--agent-dir` per role only if you want hard isolation.
- **herdr is agent-native:** the orchestrator drives workers through the `herdr` CLI from its
  `bash` tool. No special orchestration extension is required.

---

## 1. How herdr and pi work together

Source: [herdr agents docs](https://herdr.dev/tui/docs/agents/),
[agent automation](https://herdr.dev/tui/docs/agent-automation/),
[integrations](https://herdr.dev/tui/docs/integrations/).

- pi is a first-class citizen: `herdr agent start <name> --kind pi --pane <id> -- <pi args>`.
  Arguments after `--` pass **unchanged to the pi executable** — this is where per-worker
  `--tools`, `--agent-dir`, `--model` flags go.
- `herdr integration install pi` writes one extension:
  `~/.pi/agent/extensions/herdr-agent-state.ts`. It reports lifecycle state (`idle`, `working`,
  `blocked`) and the session reference, so herdr can **resume the same pi session after a server
  restart**. It honours `PI_CODING_AGENT_DIR`: with a custom agent dir, install the integration
  into that dir too.
- Automation primitives: `workspace` / `tab` / `pane` (layout), `pane run|send-text|wait-output`
  (raw terminal), `agent start|prompt|wait|read|send-keys` (lifecycle-aware), and
  `worktree create|open` (isolated git checkout opened as a workspace).
- `agent wait --until idle|done|blocked` waits on **state**, not on task completion. Community
  setups treat a **report file** as the real completion signal (see §6).
- `--no-focus` on creation commands keeps the orchestrator from yanking your view around.

## 2. How pi scopes tools and extensions (the core answer)

Source: pi 1.8.0 `docs/configuration.md`, `docs/settings.md`, `docs/cli.md`, `docs/security.md`,
`docs/packages.md` (local, authoritative for the target's version).

Pi resolves configuration in layers. Later layers override earlier ones:

| Layer | Where | What it controls |
|---|---|---|
| Agent directory (global) | `~/.pi/agent` or `--agent-dir <dir>` / `PI_CODING_AGENT_DIR` | `settings.json`, `extensions/`, `skills/`, `prompts/`, `auth.json`, `models.json`, `mcp.json`, `SYSTEM.md`, `APPEND_SYSTEM.md` |
| Project | `.pi/` in the working directory (loads **after project trust**) | same set, project-scoped; project `SYSTEM.md`/`APPEND_SYSTEM.md` replace the global ones |
| Invocation | CLI flags | `--tools`, `--extension`, `--skill`, `--model`, `--no-*` switches |

Key mechanics for role differentiation:

- **`defaultTools`** (settings, user or project): built-ins enabled at startup. Plain names replace
  the default `read,bash,edit,write`; `+name` adds, `-name` removes. Built-ins: `read`, `bash`,
  `powershell`, `edit`, `write`, `grep`, `find`, `ls`, plus `codemode` and `tool_search`.
- **`--tools` / `-t`** overrides `defaultTools` for one invocation. Same `+`/`-` syntax.
  `--no-builtin-tools`, `--no-tools` exist. **Caveat:** `--tools` does not remove MCP tools;
  their reach is set by MCP exposure, unless entries start with `mcp__`.
- **`extensions`** (settings): enable/disable list with `+`/`-` entries, including built-ins like
  `-builtin:mcp`. Project entries override user entries. `-e <path>` loads one extension for one
  run; `-ne`/`--no-extensions` disables all.
- **`pi install -l npm:<pkg>`** writes a package declaration to `.pi/settings.json` —
  **per-project extension installs** are a first-class feature.
- **`--skill`, `-ns/--no-skills`, `-np/--no-prompt-templates`, `-nc/--no-context-files`** trim the
  remaining resource types per invocation.
- **Role prompts:** `.pi/APPEND_SYSTEM.md` (or per-agent-dir `APPEND_SYSTEM.md`) appends role
  instructions to the system prompt; `SYSTEM.md` replaces it entirely. Project file wins.
- **Trust:** fresh worktrees trigger the project-trust prompt (`defaultProjectTrust: "ask"` by
  default, agent-dir setting only). An unattended worker sitting at a trust prompt shows up as
  `blocked` in herdr. For automation use `--approve`/`--no-approve` per run, a saved trust
  decision, or `defaultProjectTrust: "always"` in a role agent dir you control.

**Consequence:** two pi processes in two herdr panes are two independent config resolutions.
Same binary, different tools — by directory, by settings file, or by launch flags.

## 3. Three patterns for role separation

### Pattern A — per-role agent directories (hard isolation)

```bash
herdr agent start orchestrator --kind pi --pane w1:p1 -- --agent-dir /root/.pi-orchestrator
herdr agent start worker-1     --kind pi --pane w1:p2 -- --agent-dir /root/.pi-worker
```

- Each role dir gets its own `extensions/`, `skills/`, `settings.json`, `APPEND_SYSTEM.md`.
- Share credentials by symlinking `auth.json` (and `models.json`) from a common dir — otherwise
  each role needs its own `/login`.
- Run `herdr integration install pi` **with `PI_CODING_AGENT_DIR` set to each role dir**, so every
  role reports state and resumes.
- Strongest separation; most setup. Best when orchestrator and workers differ a lot.

### Pattern B — shared global dir + per-worktree project `.pi/` (recommended)

- Global `~/.pi/agent` holds what **every** pi needs: herdr integration, auth, model config,
  and the extensions you want everywhere.
- Each worker runs in its own git worktree (`herdr worktree create`). The worktree's
  `.pi/settings.json` trims or extends tools per role; `.pi/APPEND_SYSTEM.md` carries the role
  brief; `.pi/skills/` carries role skills.
- The orchestrator's pane cwd has its own `.pi/` with the orchestrator role.
- Matches how you already run project vs personal skills in the single-agent setup.
- Caveat: worktrees share the repo's tracked files — keep role `.pi/` files gitignored or
  committed deliberately, and remember trust prompts on first entry (§2).

### Pattern C — per-launch flags (no persistent config)

```bash
herdr agent start reviewer --kind pi --pane w1:p3 -- \
  --tools read,bash,grep,find,ls --no-skills --model <pattern>
```

- Everything rides on the `agent start` command line. Ephemeral, easy to experiment with.
- Good for a reviewer that must not edit (`--tools` without `edit,write`), or quick tests.
- Does not survive manual restarts unless your launch script reapplies it.

**Recommendation:** start with **B**, use **C** for experiments and one-off roles, move to **A**
only if roles drift far apart. All three can mix: flags override project settings, which override
the agent dir.

## 4. Suggested tool split for your setup

Reusing what you already tested in the [pi-single-agent](../pi-single-agent/CONFIGURATION_GUIDE.md)
record. This is a proposal, not a verified configuration.

| Capability | Orchestrator | Workers | Why |
|---|---|---|---|
| herdr integration (`herdr-agent-state`) | ✅ | ✅ | state + session resume for every pane |
| herdr CLI (via `bash`) | ✅ | optional | the orchestration surface itself; workers usually don't spawn |
| `read`, `grep`, `find`, `ls` | ✅ | ✅ | everyone reads code |
| `edit`, `write` | ❌ (community pattern: orchestrator never implements) | ✅ | keeps the orchestrator's context on planning/review |
| `bash` | ✅ (herdr CLI, git, checks) | ✅ (builds, tests) | different purposes, same tool |
| ask-user-question (`@juicesharp/rpiv-ask-user-question`) | ✅ | ✅ | a worker's question surfaces as `blocked` in herdr; you answer in its pane |
| web search (`pi-web-access` / Exa) | ✅ (research during planning) | optional | workers mostly need code, not the web |
| browser visual loop (`agent-browser` + `pi-agent-browser-native` + `frontend-visual-loop` skill) | ❌ | ✅ for UI tasks only | heavy toolset; give it to frontend workers, not every worker |
| OpenSpec skills/prompts | optional (planning) | ✅ if spec-driven | matches your existing workflow |
| Role prompt (`APPEND_SYSTEM.md`) | "decompose, brief, wait, review, own git; never implement" | "own the how; stay in owned files; write a report; never commit/push" | community consensus, see §6 |
| Model (`--model`) | strongest reasoning model | cheaper/faster tier for simple slices | herdr-orchestra's model-tier idea; all on your Qwen plan |

Extra levers worth knowing:

- **`codemode` / `tool_search`** can keep a large worker toolset out of the prompt until needed
  (`defaultTools: ["+codemode"]`, `codemode.mode: "only"`). Useful if a worker carries many tools.
- **Skill scope rule stays the same:** never the same skill name in global and project scope —
  pi keeps the first-discovered copy and warns.
- A **reviewer** role is cheap to add with Pattern C: read-only tools, a different model (or the
  same model at max thinking), and a findings-file contract.

## 5. Alternative: pi-native subagents (no herdr panes for workers)

Pi also has in-process/child-process delegation. The official
[subagent example](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/subagent/index.ts)
spawns a separate pi process per task with isolated context. Community packages:

| Package | Idea |
|---|---|
| [`@ferris1225/pi-subagents`](https://pi.dev/packages/@ferris1225/pi-subagents) | `researcher` (read-only) + `worker` roles, per-role model/thinking, git worktrees, results as files, swarm mode with a mandatory verifier |
| [`@naivezip/pi-swarm`](https://pi.dev/packages/@naivezip/pi-swarm) | worktree/clone isolation, `@mention` message board, async-promoting bash, monitor workers, tools register inactive (zero overhead when off) |
| [`@gjczone/pi-swarm`](https://pi.dev/packages/@gjczone/pi-swarm) | 1–128 subagents, mailbox collaboration, non-blocking coordinator |
| [`@onlinechefgroep/pi-agent-orchestrator`](https://www.npmjs.com/package/@onlinechefgroep/pi-agent-orchestrator) | permission inheritance, partition filtering, budgets, depth limits, `/agents` dashboard |
| [`@tintinweb/pi-subagents`](https://www.npmjs.com/package/@tintinweb/pi-subagents) | Claude-Code-style agents with own tools/system prompt/model; deterministic JS workflows |

**Trade-off vs herdr panes** (argument from [herdr-orchestrate](https://github.com/alexhooi/herdr-orchestrate)):
subagents are headless — a stuck API call looks like thinking, a permission dialog is an invisible
hang, and "done" is self-reported. Herdr panes give you ground truth on screen, interruptibility,
and session resume. A sensible hybrid: **herdr panes for long-lived implementer/reviewer lanes;
pi subagents for quick recon inside one lane** (parallel reads, surveys).

Note these packages are third-party code running with your full permissions — review before
installing, and none of them is tested in this record yet.

## 6. Community herdr orchestrator setups (interesting tools)

| Project | Shape | Ideas worth stealing |
|---|---|---|
| [alexhooi/herdr-orchestrate](https://github.com/alexhooi/herdr-orchestrate) | 2 orchestrator skills + `herd`, a ~700-line stdlib-Python CLI; workers are real CLI panes | `herd spawn/send/watch/triage/land/close`; flock-guarded `ledger.json` survives orchestrator death; review-gated `--no-ff` merges; trust dialogs pre-empted at spawn; orchestrator never implements |
| [herdr-orchestra](https://www.npmjs.com/package/herdr-orchestra) (npm, beta) | AI lead writes a plan with **model tiers per milestone**; coder pool in worktrees; reviewer; `orch autopilot` plain-script event manager | lead **pauses** while the script watches (no AI burning tokens on polling); checks→review→one commit per feature branch; escalation to a stronger model after failed rounds |
| [hungv47/herdr-agent-orchestration](https://github.com/hungv47/herdr-agent-orchestration) | captain + workers | one complete deliverable per worker; one brief, one verification, one exact correction |
| [djalmajr/herdr-agents skill](https://raw.githubusercontent.com/NeverSight/skills_feed/refs/heads/main/data/skills-md/djalmajr/skills/herdr-agents/SKILL.md) | role agents (scouter, planner, designer, implementer, tasker, reviewer, security-reviewer, inspector) as markdown role files | **report file = completion signal** (never poll state alone); brief lint (Goal / Owned files / Forbidden / Report / no-commit); reviewer from another model family; orchestrator owns git; "if writing the brief takes longer than the change, do it yourself" |

Recurring principles across all four:

1. **Orchestrator owns git**; workers never commit/push.
2. **Briefs name owned files and forbidden files**; disjoint ownership enables parallelism.
3. **Completion is a file or a diff you read**, not a state badge or a self-report.
4. **Review before merge**, ideally by a different model (family).
5. **Worktrees for parallel editors**; same-checkout parallel edits collide.
6. Small tasks stay with the orchestrator — delegation has a fixed cost.

## 7. Gotchas checklist for your build

- [ ] Install the herdr pi integration into **every** agent dir you create (`PI_CODING_AGENT_DIR`
      aware). Check with `herdr integration status` (pi integration version 2 for native restore).
- [ ] Fresh worktrees → trust prompt → worker shows `blocked`. Decide: saved trust, `-a`, or
      `defaultProjectTrust: "always"` in a controlled role dir.
- [ ] `--tools` does not filter MCP tools; use MCP exposure or `mcp__` entries.
- [ ] `/reload` enables tools added to `defaultTools` but does not disable removed ones; CLI
      `--tools` overrides survive reload.
- [ ] Separate agent dirs mean separate `auth.json` — symlink or re-login per role.
- [ ] herdr `idle` can be a fallback when a dialog shape is unknown — read the pane before
      auto-answering (`herdr agent read <name>`).
- [ ] Worktrees isolate files, not ports/databases/dev servers — assign shared resources explicitly.
- [ ] Qwen-plan-only setup: "reviewer from another model family" degrades to "another model /
      stronger thinking level". Note the limitation honestly in the record.

## 8. Suggested next steps

1. Decide Pattern B vs A for your roles (recommend B to start).
2. Install the herdr pi integration on the target; verify state reporting with one pane.
3. Write two role prompts (`APPEND_SYSTEM.md`): orchestrator and worker, with the report-file
   contract and no-commit rule.
4. Launch one orchestrator + one worker manually via `herdr agent start --kind pi`; verify
   `agent prompt` / `agent wait` / `agent read` round-trip.
5. Add a worktree worker and a read-only reviewer (Pattern C flags).
6. Only then consider a `herd`-style helper script or a pi subagent package for recon.

---

## Sources

- herdr docs: [agents](https://herdr.dev/tui/docs/agents/) ·
  [agent automation](https://herdr.dev/tui/docs/agent-automation/) ·
  [integrations](https://herdr.dev/tui/docs/integrations/) ·
  [configuration](https://herdr.dev/tui/docs/configuration/) ·
  [worktree lesson](https://teach.zahranm.cloud/lessons/herdr/0003-parallel-work.html)
- pi 1.8.0 local docs: `configuration.md`, `settings.md`, `cli.md`, `security.md`, `packages.md`,
  `extensions.md`, `environment-variables.md` (same version as the target machine)
- Community: [herdr-orchestrate](https://github.com/alexhooi/herdr-orchestrate) ·
  [herdr-orchestra](https://www.npmjs.com/package/herdr-orchestra) ·
  [herdr-agent-orchestration](https://github.com/hungv47/herdr-agent-orchestration) ·
  [herdr-agents skill](https://raw.githubusercontent.com/NeverSight/skills_feed/refs/heads/main/data/skills-md/djalmajr/skills/herdr-agents/SKILL.md)
- pi packages: [@ferris1225/pi-subagents](https://pi.dev/packages/@ferris1225/pi-subagents) ·
  [@naivezip/pi-swarm](https://pi.dev/packages/@naivezip/pi-swarm) ·
  [@gjczone/pi-swarm](https://pi.dev/packages/@gjczone/pi-swarm) ·
  [@onlinechefgroep/pi-agent-orchestrator](https://www.npmjs.com/package/@onlinechefgroep/pi-agent-orchestrator) ·
  [@tintinweb/pi-subagents](https://www.npmjs.com/package/@tintinweb/pi-subagents) ·
  [official subagent example](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/subagent/index.ts)
