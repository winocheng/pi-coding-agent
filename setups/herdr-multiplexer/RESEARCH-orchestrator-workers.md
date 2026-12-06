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
- **Addendum (§9):** Joel Hooks' daily-driver stack (`pi-bellwether`, `pi-until`, `pi-muster`,
  rat-king) replaces raw CLI driving with structured tools, non-blocking watches, and signed
  agent mail. `pi-until` alone is a cheap, independent win for the report-file pattern.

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
| [joelhooks' stack](https://github.com/joelhooks/pi-bellwether) (bellwether + until + muster + rat-king) | daily-driver pi extensions: structured herdr tools, session-owned watches, project desk/lanes/packets, signed agent mail | see §9 addendum — structured tools instead of raw CLI, watch-and-wake instead of polling, per-role launch profiles in an agent catalog |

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
- [ ] Report-file watches must **fail closed**: a stale report from a previous run satisfies
      `test -s report.md` before the new worker writes anything. Clear old outputs first, or gate
      on a marker unique to this run (pi-until's README documents this failure mode in detail).

## 8. Suggested next steps

1. Decide Pattern B vs A for your roles (recommend B to start).
2. Install the herdr pi integration on the target; verify state reporting with one pane.
3. Write two role prompts (`APPEND_SYSTEM.md`): orchestrator and worker, with the report-file
   contract and no-commit rule.
4. Launch one orchestrator + one worker manually via `herdr agent start --kind pi`; verify
   `agent prompt` / `agent wait` / `agent read` round-trip.
5. Add a worktree worker and a read-only reviewer (Pattern C flags).
6. Only then consider a `herd`-style helper script or a pi subagent package for recon. For
   watch-and-wake without polling, evaluate `pi-until` first (§9) — it is independent and small.

---

## 9. Addendum (2026-12-06): Joel Hooks' pi-bellwether + pi-until stack

Added from the video ["Pi Coding Agent + Herdr: Long-Running AI Agent Loops"](https://youtu.be/u2sbzYgREtQ)
(Joel Hooks, 2026-09-21) and the two repos it links. Video evidence: title, description, and
chapters read from the watch page; the **full auto-caption transcript** was pulled with yt-dlp
(see the video-fetch note below) and is saved at
[`sources/joelhooks-video-transcript.txt`](./sources/joelhooks-video-transcript.txt). Repo facts
come from the READMEs and skill files of the cloned repos. Auto-captions garble some product and
model names; those are marked uncertain rather than recorded as fact.

The video's pitch, in the author's words: pi-bellwether manages herdr panes **inside pi** "versus
raw dogging the CLI"; pi-until waits for a condition then runs a prompt — "super useful for
loops/crons/long-running agent sessions that monitor the situation". Chapters cover herdr config,
workflow management, orchestration, loop control, token optimization, and deployment/maintenance.

### What the transcript adds beyond the READMEs

- **Production, not a demo.** The loop runs his "Drover" email automation for a real business:
  hundreds of new users daily, one pi session alive **five to six days** through many compactions,
  woken every couple of hours by a pi-until recurrence with its own prompt.
- **pi-until in the wild:** waiting for a PR's GitHub checks to settle (a script under the hood),
  waiting on a business milestone (a coupon smoke test "run 140 times"), crons, and future
  notifications; errors alert the owner through a bot integration.
- **Model austerity is the reason for tiers:** a frontier model orchestrates while a cheaper model
  executes, because "I'm burning my tokens at an alarming rate". Same shape as herdr-orchestra's
  model tiers (§6). Exact model names are garbled in the captions — not recorded.
- **pi-intercom** carries orchestrator↔worker chat in the video. Muster's README says rat-king
  replaces it ("pi-intercom is not needed") — the stack evolved after this video.
- He also uses **pi-subagents** occasionally but prefers visible panes he can jump into and steer.
- **pi as the harness for other vendors:** he runs Claude through a bridge extension that calls
  the Claude CLI underneath, keeping pi's tools/extensions (and staying inside Claude's ToS).
- **Remote/mobile:** mosh from laptop/phone into the same herdr session; he rates pi's TUI best on
  mobile. herdr layout habit: one workspace per project folder, named tabs, bellwether's widget
  showing each watch and its pane.

> **Video-fetch note (this machine).** pi-web-access 0.48.0 could not fetch the video: its YouTube
> path needs an AI Studio Developer key or gemini.google.com cookies, and this machine has neither
> (HK region; Gemini access is Vertex-only). Vertex ADC is blocked by the package's video
> availability gate even though Vertex itself supports YouTube URLs. Workaround used: yt-dlp
> auto-captions. Details in the archived guide's changelog (2026-12-06).

### The stack, layered

```text
herdr (terminals)  →  Bellwether (runtime control)  →  Muster (projects, lanes, packets, desk)
                          ↑ wakes                        ↑ mail
                     pi-until (delivery arbiter)  ←  rat-king (signed agent mail, names/DIDs)
```

| Package | What it is | Install |
|---|---|---|
| [pi-bellwether](https://github.com/joelhooks/pi-bellwether) | Four structured pi tools for herdr: `herdr_layout`, `herdr_pane`, `herdr_agent`, `herdr_watch`. Direct socket requests (Effect + XState), typed errors, bounded receipts, no shell-outs. Watches race event waits against 5-second liveness probes, survive `/reload` with absolute deadlines, and wake by policy (`agent` / `notify` / `silent`). Ships a human-invoked skill (`disable-model-invocation: true`) | `pi install git:github.com/joelhooks/pi-bellwether` |
| [pi-until](https://github.com/joelhooks/pi-until) | Session-owned, non-blocking **shell-condition watches** (`start`: exit 0 = true, poll with jitter) and **recurring follow-ups** (`repeat`: immutable task packet on a cadence). One session-wide arbiter delivers at most one follow-up at a time; survives `/reload` and graceful quit; other extensions can share the queue via `pi-until:follow-up` | `pi install git:github.com/joelhooks/pi-until@main` |
| [pi-muster](https://github.com/joelhooks/pi-muster) | Project manager on top: project = herdr space, lane = tab, **agent = catalog row with a full launch profile**, packet = hash-named harvested result, desk = operator queue. One writer per lane, a land gate that proves the exact candidate. Requires bellwether + rat-king + pi-until | `pi install git:github.com/joelhooks/pi-muster` |
| [rat-king / pi-ratking](https://github.com/joelhooks/rat-king) | Signed (optionally encrypted) mail between **named** agents; names map to DIDs; turn records prove a pi's `working`/`done` state; owns urgency, batching, withdrawal, delivery through pi-until. Pre-alpha | part of the muster stack |

### What this changes in this report's recommendations

1. **Structured tools vs raw CLI (§1, §4).** Bellwether is a worked alternative to driving herdr
   through `bash`: typed actions, bounded evidence (12 lines / 2 KiB, ANSI-stripped, marked
   UNTRUSTED), explicit failure codes, guarded pane close. It makes the orchestrator's tool
   surface larger but its behaviour more predictable. The §3 scoping patterns still apply —
   bellwether/muster tools belong on the **orchestrator (desk)**, not on every worker.
2. **Watch-and-wake vs polling (§6 principle 3).** pi-until turns the report-file completion
   signal into a primitive: `until({action:"start", condition:"test -s .reports/worker-1.md"})`
   wakes the orchestrator when the report lands — zero model turns spent waiting. This is the
   cheapest piece of the stack to adopt and it works **without** bellwether, muster, or rat-king.
3. **Per-role launch profiles (§3).** Muster's agent catalog row stores a full launch profile per
   role — the same idea as Pattern A/C, but persisted and managed. Evidence that role-separated
   pi launches are the right shape.
4. **Pi-to-pi prompts by mail, not keystrokes.** In the full stack, `herdr_agent prompt` to a pi
   emits a routed message its Muster owner claims; pi turn state comes from rat-king turn records,
   and `agent_state` watches **refuse pi panes**. Consequence: **bellwether alone cannot prompt pi
   workers** (`PromptUnrouted` without a Muster owner). Without muster, keep using the herdr CLI
   for pi prompts, or use bellwether only for layout/reads/watches on non-pi agents.

### Caveats before adopting

- The ecosystem is young and opinionated: rat-king is **pre-alpha**; bellwether pins Effect
  4.0.0-beta and XState 5; muster defaults two paths to the author's own rig
  (`MUSTER_WORKER_WORKTREE`, `MUSTER_DESK_EXTENSION`).
- Muster **requires** rat-king + pi-until + bellwether together; there is no fallback transport.
- pi-until conditions are arbitrary shell with pi's full permissions — even if the `bash` tool is
  disabled. Conditions must be side-effect-free and fail closed (see §7 checklist).
- All of it is third-party extension code running with your permissions; review before install,
  and nothing here is tested in this record yet.

### Adoption ladder for this setup

1. **Now-cheap:** `pi-until` on the orchestrator for report-file watches and recurring check-ins.
   Independent, small, matches the community completion-signal discipline.
2. **Optional:** `pi-bellwether` for structured layout/read/watch control; keep herdr CLI for
   prompting pi workers until/unless muster is adopted.
3. **Full stack:** muster + rat-king only if you want the desk/lane/packet workflow with signed
   mail and turn-record truth. That is a bigger commitment than §3 Pattern B + herdr CLI, which
   remains the recommended starting point.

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
- Addendum sources: [video: Pi Coding Agent + Herdr: Long-Running AI Agent Loops](https://youtu.be/u2sbzYgREtQ)
  (Joel Hooks, 2026-09-21; title/description/chapters read from the watch page) ·
  [pi-bellwether](https://github.com/joelhooks/pi-bellwether) ·
  [pi-until](https://github.com/joelhooks/pi-until) ·
  [pi-muster](https://github.com/joelhooks/pi-muster) ·
  [rat-king](https://github.com/joelhooks/rat-king) (READMEs + skill files of cloned repos)
- pi packages: [@ferris1225/pi-subagents](https://pi.dev/packages/@ferris1225/pi-subagents) ·
  [@naivezip/pi-swarm](https://pi.dev/packages/@naivezip/pi-swarm) ·
  [@gjczone/pi-swarm](https://pi.dev/packages/@gjczone/pi-swarm) ·
  [@onlinechefgroep/pi-agent-orchestrator](https://www.npmjs.com/package/@onlinechefgroep/pi-agent-orchestrator) ·
  [@tintinweb/pi-subagents](https://www.npmjs.com/package/@tintinweb/pi-subagents) ·
  [official subagent example](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/subagent/index.ts)
