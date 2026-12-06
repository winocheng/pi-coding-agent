# Research: Why Tools and Skills Under-Trigger, and How to Fix It

**Date:** 2026-12-06 · **Question:** in the single-agent pi setup, web search and the
agent-browser/frontend loop fire far too rarely without explicit hints ("research", "check the
page"). Library/setup questions get answered from local files; frontend work gets declared done
without a browser. Gemini's web app and GitHub Copilot feel much better at this. What is lacking?
**Status:** diagnosis verified against the live machine. **Fix 1 applied 2026-12-06**: the
constitution lives at [`AGENTS.md`](./AGENTS.md) (symlinked to `~/.pi/agent/AGENTS.md`), with an
added human-facing-writing rule; `asd-ste100` moved to personal scope so every project can load
it. Verified with a fresh `pi -p` session from `/tmp`. Remaining fixes are proposals.

---

## TL;DR

- **The missing layer is a constitution, not a skill finder.** This machine has **no AGENTS.md
  anywhere** — no `~/.pi/agent/AGENTS.md`, no project `AGENTS.md`, no `APPEND_SYSTEM.md`
  (verified). Pi's only routing signals are skill/tool descriptions plus one generic line:
  *"load a skill's file when the task matches its description."* Nothing ever says
  "search first for library questions" or "UI work is not done until seen in a browser."
- **Pi is a minimal harness by design.** Gemini's web app bakes search into the serving loop;
  Copilot bakes verification into its product. Pi leaves tool use to model discretion — and
  expects **you to write the standing rules**. That is the "loop you own instead of rent" trade.
- **Your skill descriptions are already good.** The frontend-visual-loop description is rich
  with trigger phrases. The gap is the always-in-context rules layer above them, plus model
  tier: mid-tier Qwen models under-route proactively (community evidence below).
- **Fix ladder:** global AGENTS.md constitution (§5, draft included) → per-project rules →
  description/eval discipline → stronger model for autonomous work → extension hooks for hard
  rules. A skill router/finder is **not needed at ~10 skills** (§7).

---

## 1. How pi routing actually works (verified, pi 1.8.0)

From `docs/skills.md` and `dist/core/skills.js` (`formatSkillsForPrompt`):

- At startup pi puts each skill's **name + description only** into the system prompt, with the
  instruction: *"Use the read tool to load a skill's file when the task matches its description."*
- Full instructions load **only when the model decides to read them**. There is no forced
  invocation, no keyword hook, no router. Description = the entire routing surface.
- Tools are likewise declared by their descriptions; `defaultTools`/`--tools` control availability,
  not eagerness. pi-web-access defaults to `toolActivation: "auto"` (this machine has no
  `web-search.json`, so defaults apply — the web tools are declared, not hidden).
- Context files (`AGENTS.md` in the agent dir, cwd, and parents) load **every session**,
  independent of skill matching. This is the standing-rules layer — and it is empty here.

**Verified absences on this machine:**

| File | State |
|---|---|
| `~/.pi/agent/AGENTS.md` (global rules) | ❌ does not exist |
| `~/.pi/agent/APPEND_SYSTEM.md` / `SYSTEM.md` | ❌ do not exist |
| project `AGENTS.md` / `.pi/APPEND_SYSTEM.md` | ❌ do not exist |
| enabled models | `qwen3.7-plus`, `qwen3.8-flash`, `qwen3.8-max`, `qwen4-max` (plan provider) |

So the agent's entire proactive-routing guidance is: good descriptions + a mid-tier model's
judgment. Under-triggering is the predictable result, not a malfunction.

## 2. Why Gemini web app and Copilot feel better

| Product | Where the behavior lives |
|---|---|
| Gemini web app | Search/grounding is a **product-level serving decision** — retrieval happens in the loop whether or not the model "decides" to ask |
| GitHub Copilot | Harness-level instructions and product integrations carry the verification habits |
| pi | **Nothing is forced.** The harness is minimal; standing behavior must come from your context files, extensions, or prompts |

This is not a pi defect — it is the design trade. The fix is to supply the layer the other
products ship for you.

## 3. What the community does (evidence)

1. **"AGENTS.md as constitution, skills as playbooks"**
   ([freeCodeCamp, 2026-10-20](https://www.freecodecamp.org/news/how-to-make-your-coding-agent-check-its-work-in-the-browser/)).
   The author hit exactly your problem: an agent with a browser still does "opened /route, page
   loaded, verification complete" theater. Fix: a short, always-visible AGENTS.md rule —
   *"User-visible work is not complete until the affected behavior has been verified in the
   running application… A successful build, type check, or unit test suite does not replace
   browser verification"* — pointing at a browser-review **skill** that holds the procedure.
   Constitution stays ~10 lines; the playbook costs context only when loaded.
2. **A real pi harness AGENTS.md**
   ([earlyaidopters/marks-pi-harness](https://github.com/earlyaidopters/marks-pi-harness/blob/56683168/AGENTS.md))
   encodes precisely your two complaints as standing rules: *"For anything with a UI: LOOK at
   it… Never declare web work done from logs alone"*, plus a whole web-research discipline
   (necessity checks, query shape, snippets-are-leads-not-facts, dedicated routes for
   YouTube/GitHub). Proof this is the idiomatic pi fix.
3. **Skill routing fails silently**
   ([Mastering Claude](https://mastering-claude.com/en/extending-skills-mcp-subagents-hooks-plugins/skill-routing-fails-silently/),
   [Claude skills docs](https://code.claude.com/docs/en/skills)): invocation is semantic matching
   between the user's vocabulary and the description; a mismatch produces a confident answer
   with **no signal** that a skill was skipped. Fixes: trigger phrases users actually say, key
   use case first, and an eval habit — 10 prompts that should trigger, 10 that should not, run
   in **fresh sessions**, plus a positive control.
4. **Rules that must hold every time belong in hooks, not skills** (Claude docs,
   "Claude stops following a skill"): skill content is read once and can be lost to compaction;
   an always-on rule needs the constitution or an event hook. Pi's equivalents: context files
   (re-injected every session) and extension events (`before_agent_start`, `tool_call`,
   `agent_before_settle`).
5. **Routers help weak models most**
   ([jev-skill-router](https://github.com/abgregs/jev-skill-router)): in cross-model probes,
   haiku loaded *no* skill unrouted and the right one when routed; stronger models found task
   skills either way — but **even frontier models skip workflow skills** (did raw `git` instead
   of the git-commit skill, 2 of 3 sessions). Two implications: your mid-tier Qwen models are
   exactly the population that benefits from explicit routing pressure, and a constitution
   helps *any* model for workflow rules.

## 4. Diagnosis of this setup

| Layer | State | Verdict |
|---|---|---|
| Skill descriptions | Rich, trigger-phrase-heavy (frontend-visual-loop, pi-skill-authoring) | ✅ good |
| Tool descriptions | Detailed (pi-web-access, agent-browser) | ✅ good |
| Tool availability | Web tools declared by default; browser tools active | ✅ not the blocker |
| **Standing rules (AGENTS.md / APPEND_SYSTEM)** | **Absent everywhere** | ❌ **the main gap** |
| Enforcement (hooks/extensions) | None beyond the packages' own | ❌ secondary gap |
| Model tier | flash/plus for daily work | ⚠️ contributes; max tier routes better |
| Eval habit | None — under-triggering noticed anecdotally | ⚠️ add a prompt test set |
| Compaction | Long sessions drop loaded skill bodies; nothing re-anchors them | ⚠️ constitution survives compaction, skills don't |

## 5. Fix ladder (in order of leverage/cost)

### Fix 1 — Global constitution: `~/.pi/agent/AGENTS.md` (do this first)

Short, always in context, names the playbooks. Draft tailored to this machine's tools:

```markdown
# Working rules

## Web research first
- For libraries, frameworks, setup guides, versions, APIs, error messages, or "how do people
  do X" questions: run web_search (pi-web-access) as the FIRST step, before answering from
  memory or digging through files. Prefer official docs + recent community guidance.
- Exception: questions about THIS project's own code, config, or recorded state — read local
  files first; search only for external facts they reference.
- A search snippet is a lead, not a fact. Fetch the page before relying on it. Say plainly
  when something could not be verified.

## UI work is verified in a browser
- User-visible work (components, styles, routes, pages) is NOT done until the affected
  behavior has been exercised in a real browser with agent_browser and looked at.
- Follow the frontend-visual-loop skill for the procedure: screenshot before/after, console +
  errors alongside every capture, viewport sweep, per-component audit.
- A successful build, type check, or unit test does not replace browser verification.
- Never declare web work done from logs or source code alone.

## Act and verify
- Act, don't describe: execute with tools and verify the result.
- Verify before reporting complete; state confirmed results plainly, name gaps honestly.
```

Notes:
- Keep it under ~40 lines. It is a constitution, not a playbook — procedures stay in skills.
- It loads in **every** project (agent-dir context file), survives compaction, and directly
  targets both complaints without needing trigger words from you.
- The same pattern scales to the herdr setup: orchestrator/worker `APPEND_SYSTEM.md` role
  prompts inherit these rules (§8).

### Fix 2 — Per-project AGENTS.md

Repo-specific rules on top (this repo already has recording conventions in its README; an
AGENTS.md would make them agent-binding). Project files override/extend, they don't replace
the global constitution.

### Fix 3 — Description + eval discipline

- Descriptions are already strong; keep the key use case first and add natural phrasings you
  actually type ("how do I set up…", "which lib should…", "does this look right").
- Build a small test set: ~10 prompts that should trigger search/browser, ~10 that should not
  (local-code questions), run each in a **fresh session**, compare before/after the
  constitution. This turns "feels sparse" into a number.

### Fix 4 — Model tier for autonomous work

Use `qwen3.8-max`/`qwen4-max` when you expect proactive tool use without hints; keep flash for
cheap, explicitly-instructed work. In the herdr setup this maps to orchestrator tier vs worker
tier (matches the model-austerity pattern in the orchestrator research).

### Fix 5 — Extension hooks for hard rules (only if Fix 1 under-delivers)

Pi extensions can enforce what prose cannot: e.g. a `tool_call`/`agent_before_settle` handler
that injects a verification reminder when frontend files were edited this turn, or a
`before_agent_start` hook that re-states the two rules after compaction. Keep it fail-open
(reminders, not blocks) — jev-skill-router's lesson: hard gates turn router misses into
session losses. This is the pi equivalent of Claude Code hooks for "must hold every time".

### Fix 6 — Prompt templates for explicit flows

`~/.pi/agent/prompts/research.md`, `verify-ui.md` → `/research <topic>`, `/verify-ui`. Cheap,
deterministic escape hatches when you want the flow guaranteed.

## 6. Compaction: why long sessions get worse

Loaded skill bodies live in the transcript; compaction can drop them, and pi does not re-read
skill files automatically. Context files (AGENTS.md) are re-injected every session/turn
boundary. So: **rules that must survive long sessions belong in the constitution**, with the
skill named as the playbook to re-load. This matches the Claude docs' guidance and explains
why behavior decays in exactly the long frontend sessions where you noticed it.

## 7. Do you need a skill finder / router?

| Option | What it is | Verdict for this setup |
|---|---|---|
| [jev-skill-router](https://github.com/abgregs/jev-skill-router) | Judge model scores every skill per turn; invoke/suggest bands + fail-open gate (Claude Code hooks) | Overkill at ~10 skills; costs a model call per skill per turn; its own docs: not a cost/latency saver. Revisit at 50+ skills |
| [AgentSkillFinder](https://github.com/DhruvMiyani/agent-skill-finder) (ASF) | Offline BM25 + Jaccard routing, narrows to 3–5 skills via prompt hook; no LLM | Same: built for 100+ skill catalogs; pi would need a custom hook adapter |
| A "skill finder" **skill** | Meta-skill that lists/searches skills when asked | Does not fix proactive routing — it only fires when you ask about skills. The constitution naming the two playbooks achieves more, cheaper |

**Recommendation: no router now.** Pi lists every skill description without a budget cut (unlike
Claude Code's 1%-of-context listing budget), so your descriptions are all visible. The failure
is missing standing intent, not catalog size. Fix 1 addresses it directly.

## 8. Carry into the herdr setup

- Orchestrator role prompt: research-first during planning/decomposition; verify worker
  reports against real output.
- Worker role prompts: browser-verification rule for UI slices; report-file contract.
- The constitution text from Fix 1 is the base; role `APPEND_SYSTEM.md` files specialize it.
- Worker model tiers: cheap workers get *explicit* skill instructions in their briefs (weak
  models route poorly); stronger tiers get the standing rules.

## 9. Suggested next steps

1. ~~Apply Fix 1 (global AGENTS.md draft above)~~ — **done 2026-12-06**; the applied file is
   [`AGENTS.md`](./AGENTS.md) (adds the asd-ste100 writing rule to the draft above).
2. Run the §5 Fix-3 test set before/after; record the hit rate in this repo.
3. Add per-project AGENTS.md where conventions matter (this repo first).
4. Re-test in a long session (post-compaction) to confirm the rules survive.
5. Only if gaps remain: prototype the Fix-5 reminder extension.

---

## Sources

- Local, verified: pi 1.8.0 `docs/skills.md`, `docs/configuration.md`, `dist/core/skills.js`;
  pi-web-access 0.48.0 `tool-activation.ts`/`index.ts`; machine state (`~/.pi/agent`,
  `settings.json` enabledModels); this repo's skill descriptions
- [freeCodeCamp — How to Make Your Coding Agent Check Its Work in the Browser](https://www.freecodecamp.org/news/how-to-make-your-coding-agent-check-its-work-in-the-browser/) (constitution/playbooks pattern)
- [marks-pi-harness AGENTS.md](https://github.com/earlyaidopters/marks-pi-harness/blob/56683168/AGENTS.md) (real pi standing rules for UI verification + web research)
- [Claude Code skills docs](https://code.claude.com/docs/en/skills) (routing, troubleshooting, hooks-vs-skills, listing budget)
- [Skill routing fails silently](https://mastering-claude.com/en/extending-skills-mcp-subagents-hooks-plugins/skill-routing-fails-silently/) ·
  [Claude Academy troubleshooting](https://academy.claude.com/tutorials/troubleshooting-skills)
- [jev-skill-router](https://github.com/abgregs/jev-skill-router) (cross-model routing evidence, gate design)
