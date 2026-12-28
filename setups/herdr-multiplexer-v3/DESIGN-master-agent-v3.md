# Design Draft: Always-On Personal Master Agent (v3)

**Status:** Early vision & architecture draft (planned after v1/v2 coding + mobile polish).

**Prerequisite state (2026-12-24):** v1 is verified and extended (designer role, model
split, 429 reclassifier, greenfield skill — guide §12–§23). v2 mobile polish is partly
done: the ColliePWA door is live via Cloudflare Tunnel + Access and phone-verified; the
structured-UI bridge passed its Phase 0 spike and awaits an owner direction decision; the
`pi-modulator` worker trial is pending, gated on a Pi ≥ 1.9 upgrade. v3 remains a draft —
no implementation started. Some building blocks already exist: Collie's `durable` source
(upstream ≥ 1.22) for a mobile surface, and `pi-until` for in-session watches (its ~23 d
cap means reboot-proof cadences still need systemd/cron, per the standing watch rules).

**Goal:** Layer a self-hosted, always-on personal master agent ("Chief of Staff / Companion")
**above** the existing Herdr + Pi coding stack so it can oversee all coding sessions, connect
to personal tools (email, calendar, web watches), remember preferences long-term, and reach
out proactively in a warm, approachable, messaging-native way — with zero proprietary cloud
lock-in.

---

## 1. Two-Tier Architecture: Keep the Coding Stack, Add a Durable Top Layer

The coding agents (`herdr` + `pi-orch` + `~/.pi-worker` + `~/.pi-designer`) and the personal
master agent have fundamentally different runtime needs. Rather than rewriting the working
coding stack, v3 introduces a **two-tier split** on the home server:

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ TIER 1: Always-On Personal Master Agent                                   │
│ Runtime: `@earendil-works/pi-durable` (SQLite + systemd, reboot-proof)    │
│ Mobile Surface: Telegram / Discord bot AND/OR ColliePWA `durable` source  │
│                                                                           │
│  • Warm persona (`PERSONA.md`) + configurable check-in cadence            │
│  • Inspectable, editable, forgettable OKF memory + CN/EN/JP hybrid index  │
│  • Goal tracker + durable cron/event scheduler (survives reboots)         │
│  • Host-side Security Sentinel (scoped approvals + System One risk check) │
│  • Full audit trail ("what I did" + "what I plan to do next")             │
│  • Blind credential vault (agent calls typed tools, never sees tokens)    │
└──────────────────┬───────────────────────────────────┬────────────────────┘
                   │ Typed delegation tools            │ Narrow connectors
                   │ (`herdr`, `herdr-worker`,         │ (IMAP/OAuth, CalDAV,
                   │  `launch-orch.sh`)                │  browser, web feeds)
                   ▼                                   ▼
┌──────────────────────────────────────┐  ┌─────────────────────────────────┐
│ TIER 2: Coding Stack (UNTOUCHED)     │  │ Personal Services               │
│ Stock `herdr` + `pi-orch` +          │  │ • Dedicated Agent Email alias   │
│ `~/.pi-worker` + `~/.pi-designer` +  │  │ • Primary Email (read / draft)  │
│ OpenSpec + `role-guard` +            │  │ • Calendar (read / propose)     │
│ `bash-decision-guard` + `pi-modulator`│ │ • Web watches & browser tasks   │
└──────────────────────────────────────┘  └─────────────────────────────────┘
```

### Why `pi-durable` for Tier 1 (and *not* for Tier 2)
- **Tier 1 (`pi-durable`):** Screenless, SQLite-backed, survives crashes/reboots mid-turn,
  natively parks human approvals in storage without holding memory, supports real multi-day
  schedules without `pi-until` hacks, and renders natively as structured chat + cards on mobile
  (zero PTY width constraints).
- **Tier 2 (`pi` CLI in `herdr`):** Keeps the existing terminal workflow, SSH access, OpenSpec
  orchestrator/worker loop, and all Pi CLI extensions unchanged.

---

## 2. Meta Muse Feature Audit & What to Steal

Meta's **Muse** (launched Sept 2026, rolled out globally Nov–Dec 2026) is the clearest
reference implementation of a mainstream personal AI agent. Below is a full audit of its
feature set and how each maps to a self-hosted home-server architecture.

### 2.1 High-Value Features to Steal

| # | Muse Feature | What Muse Does | How We Adapt It (Self-Hosted) |
|---|---|---|---|
| 1 | **Messaging-native UX + Voice** | Talks like texting a person (Muse app / WhatsApp) with voice mode — no terminal jargon. | Front Tier 1 with **Telegram** (natural chat, voice notes via Whisper/STT, instant push) and/or **ColliePWA's native `durable` source** (`@colliepwa/durable-sdk`). |
| 2 | **Host-side Security Sentinel + Scoped Approvals** | A separate security agent checks every connector action and outbound request against granted permissions. Approvals can be **one-time, session-scoped, task-scoped, time-bounded, or persistent**. | Reuse our **System One (`decision-model`)** pattern as a host-side policy gate on Tier 1 tool calls, plus a small SQLite `permissions` table supporting *once / this task / 24h / always* scopes with 1-tap approval cards. |
| 3 | **Blind Credential Vault** | Credentials/OAuth tokens live in host storage; the agent invokes connectors without ever seeing raw passwords or tokens. | Keep all OAuth/IMAP/API secrets in a host-side connector daemon/env **unreachable by the agent** (no raw `bash` or file-read on secret dirs); expose only typed RPC tools (`list_email`, `draft_email`, `list_calendar`). |
| 4 | **Complete Audit Trail ("Did & Plans To Do")** | Shows a full log of every action taken, every permission approved, and every upcoming planned/scheduled step; user can ask *"what are you doing and what can you access?"* | Log every tool call, approval decision, and scheduled job in SQLite (`audit_log`, `scheduled_jobs`) and expose a `/audit` command + read-only web view so the agent can always answer truthfully from ground truth. |
| 5 | **Inspectable, Editable, Forgettable Memory** | Remembers details mentioned once (people, preferences, dietary notes, active projects), lets users view/edit memories, or say *"forget X"*. | Store Warm memory as a git-tracked **Open Knowledge Format (OKF v0.3)** bundle (`people/`, `projects/`, `preferences/`, `goals/`, `commitments/`) with provenance (`sources`), trust (`generated`/`verified`), and freshness (`status`/`stale_after`). Edit in VS Code/Obsidian or delete any file to forget. |
| 6 | **Goal-Driven Background Work & Check-In Cadence** | Turns a high-level goal into a multi-step plan, advances it in the background while the app is closed, and lets the user tune how often it checks in. | Use `pi-durable` persistent goal records + scheduled wakeups with a configurable **cadence policy** (quiet hours, urgent-interrupt vs. morning/evening digest). |
| 7 | **Dedicated Agent Email ("Muse Mail")** | Gives the agent its own email address so users can forward/CC receipts, invites, or threads without exposing their entire primary inbox immediately. | **Huge Day-1 win:** Create a dedicated mailbox/alias (e.g., `agent@<domain>` or dedicated Gmail/Fastmail alias) that you forward/CC items to *before* ever connecting your primary inbox. |
| 8 | **Selective / Proactive Email Triage** | Scans email proactively to surface only what matters instead of downloading/dumping the whole inbox into context. | Run a cheap, **tool-less** triage pass on new unread headers/snippets to flag urgent items and extract structured facts, passing only curated summaries to the Master Agent. |
| 9 | **Live Browser Work + Human Takeover** | Opens a real browser to research/fill forms while letting the user watch and take over (e.g., for logins/CAPTCHAs without exposing passwords). | Pair our existing headless Chromium / `agent-browser` stack with an optional on-demand live view (noVNC / Playwright trace / screenshot stream over private Tailscale/Access) for manual login/takeover. |
| 10 | **Self-Built Custom Connectors** | Can scaffold custom connectors from a service's API when no built-in integration exists. | Let the Master Agent delegate connector scaffolding to **`pi-orch` + `~/.pi-worker`** in a dedicated `connectors/` repo, then enable the new connector only after your review & approval. |

### 2.2 Muse Features to Explicitly Skip

| Muse Feature | Why Skip for Self-Hosted v3 |
|---|---|
| **Outbound AI phone calls (PSTN)** | High telephony/regulatory/billing complexity for niche value; revisit only if genuinely needed. |
| **Meta social / ads / glasses integrations** | Proprietary Meta Accounts Center lock-in (Instagram/Facebook/Threads/Shopify/Ray-Ban). |
| **Confidential VM hardware attestation** | Solves "don't trust Meta's cloud host." On your own Debian home server, you already own the hardware and OS. |
| **Autonomous purchasing / payment methods** | High blast radius; keep financial actions strictly human-executed (agent prepares links/carts/comparisons only). |

---

## 3. Attention & Empathy Layer (One Calm Chat Window)

A personal agent feels overwhelming when every background job posts straight into chat. Tier 1
keeps the UX stripped-down and human through four invariants:

1. **One front stage, silent backstage:**
   - All noisy work (email sweeps, calendar polling, `herdr` coding-pane checks, memory
     consolidation) runs in **ephemeral, isolated background turns** logged to SQLite
     (`audit_log`). Background jobs **never** post directly to the user's chat thread.
   - Only curated items promoted by the attention router cross into the single front-stage chat.
2. **3-bucket attention router + interrupt budget:**
   Every background candidate is scored (reusing a cheap System One 0–4 ordinal rubric or
   lightweight classifier, conditioned on user preferences, current calendar status, and quiet
   hours):
   - **`SILENT` (~85–90%):** Update state/memory quietly; say nothing.
   - **`DIGEST` (~8–12%):** Queue into one warm, concise check-in (e.g., morning brief or
     evening wrap-up).
   - **`INTERRUPT` (~1–3%):** Message immediately **only** when time-sensitive *and* actionable
     now, capped by a daily interrupt budget and quiet hours.
3. **Decision-first framing (never dump raw lists):**
   Cross-reference calendar, memory, and coding state *before* speaking. Surface only what needs
   the user's call and propose a concrete default next step so the user can reply with one word
   or one tap.
4. **Reaction-based calibration:**
   Track whether proactive nudges are acted on, dismissed, or ignored. Repeatedly ignored
   categories automatically demote (`INTERRUPT` → `DIGEST` → `SILENT`), tuning the agent to the
   user's real threshold over time.

---

## 4. Context & Knowledge Management (OKF v0.3 + Trilingual Hybrid Search)

To prevent the single chat thread from ever overflowing the context window while retaining
months of **trilingual (Chinese / English / Japanese)** personal history, Tier 1 separates
**isolated backstage execution** from a **3-tier knowledge store** combining **Open Knowledge
Format (OKF v0.3)** as the canonical Warm source of truth with a rebuildable **multilingual
hybrid search index**:

1. **Isolated backstage turns (zero pollution):** Each background sweep (email triage, calendar
   diff, coding-pane poll) runs in its own throwaway micro-context, writes only compact
   structured facts/candidates to SQLite or OKF, and is discarded immediately. Raw inbox text
   never enters the main chat history.
2. **3-tier memory hierarchy:**
   - **Hot (always in prompt, ~1.5–3 KB budget):** `PERSONA.md` + a tiny pinned `PROFILE.md`
     (core preferences, quiet hours, VIP contacts, active goals) + rolling last ~10–15 front-stage
     turns + a compact rolling summary of older turns.
   - **Warm — Canonical Source of Truth (Git-tracked OKF v0.3 bundle):**
     Plain Markdown concept files with YAML frontmatter under `~/.master-agent/memory/`
     (`people/`, `projects/`, `preferences/`, `goals/`, `commitments/`), plus auto-generated
     `index.md` files for **progressive disclosure** and cross-linked graph edges (viewable via
     Obsidian or OKF's bundled `viz.html`). Uses OKF v0.3 built-in fields:
     - `tags`: canonical + trilingual aliases (e.g. `[alex, アレックス, 亚历克斯]`)
     - `sources`: provenance links (chat timestamp, email ID, calendar invite)
     - `generated` / `verified`: trust tiers (agent-inferred vs. user-confirmed)
     - `status`, `superseded_by`, `stale_after`: lifecycle, contradiction tracking, and expiry
     *(Enterprise OKF extras like `Attested Computation` are optional and omitted.)*
   - **Warm — Derived Hybrid Search Index (SQLite, rebuildable from OKF):**
     Standard whitespace FTS5 struggles on CJK segmentation and cannot do cross-lingual recall
     (e.g., saving a fact in Chinese and querying in English or Japanese). The index therefore
     pairs:
     - **Dense multilingual embeddings** (`sqlite-vec` + a multilingual model such as `bge-m3`
       or `Qwen3-Embedding`) for cross-lingual CN ↔ EN ↔ JP semantic recall, and
     - **Lexical keyword search** (SQLite FTS5 with `trigram` tokenizer) for exact names,
       dates, project slugs, and CJK substrings,
     combined via **Reciprocal Rank Fusion (RRF)** to return top OKF concept paths for the
     agent to read on demand.
   - **Cold (append-only SQLite archive, never auto-loaded):** `pi-durable` runtime state, full
     chat transcripts, `audit_log`, `scheduled_jobs`, and reaction calibration scores —
     searchable only when explicitly asked (*"what did Alex say last month?"*).
3. **Nightly consolidation & decay:** A quiet background job merges duplicate OKF concepts,
   marks superseded facts (`status: superseded`, `superseded_by`), expires items past
   `stale_after`, regenerates `index.md`, commits the git diff (easy to inspect/revert), and
   re-indexes changed files into SQLite so Hot and Warm tiers stay crisp indefinitely.

---

## 5. Security Model (Non-Negotiable for Personal + Server Access)

Combining **untrusted external inputs** (email, calendar invites, web pages) with **home-server
execution** creates an indirect prompt-injection hazard. Tier 1 enforces four hard guardrails:

1. **No raw `bash` tool on Tier 1:** The Master Agent never runs arbitrary shell commands. It
   only calls narrow, typed tools (Herdr delegation, email, calendar, memory, scheduler). Any
   real code/shell work happens inside Tier 2's guarded coding profiles.
2. **Quarantined untrusted parsing:** Raw email bodies, calendar descriptions, and scraped web
   pages are first summarized/extracted by a **tool-less** LLM sub-call before entering the
   Master Agent's tool-calling context.
3. **Read-autonomous, write-gated (Sentinel):**
   - *Autonomous:* reading calendar/email headers, summarizing coding sessions, drafting replies,
     updating scratchpad/reminders.
   - *Explicit 1-tap approval required:* sending an email, replying to/creating external calendar
     invites, launching a coding task triggered by external content, or granting a new
     permission scope.
4. **Full auditability & instant kill switch:** Every action logs `(timestamp, trigger, tool,
   args_digest, approval_scope, outcome)` to SQLite, with a single `/pause` command to halt all
   proactive background loops immediately.

---

## 6. Typed Tool Surface (Master Agent → Coding Stack & Personal World)

### Coding Supervision Tools (reusing v1 scripts)
- `list_coding_sessions()` — reads `herdr api snapshot` (workspaces, panes, statuses, idle/blocked).
- `launch_project_orch(project, goal)` — wraps `launch-orch.sh` to open a Herdr workspace and
  start `pi-orch`.
- `read_orch_status(target)` — reads recent `pi-orch` output + `git status` + active OpenSpec
  `tasks.md` progress.
- `message_orch(target, text)` — relays your conversational reply or new task to `pi-orch`.

### Personal & Companion Tools
- `memory_search` / `memory_browse` / `memory_upsert` / `memory_forget` — trilingual hybrid
  search (`sqlite-vec` + FTS5 trigram + RRF) and progressive `index.md` browsing over the
  git-tracked OKF v0.3 bundle.
- `goal_create` / `goal_update` / `schedule_job` / `list_audit_log` — background goal plans,
  durable alarms/cron, and transparency queries.
- `email_list_unread` / `email_read_summary` / `email_draft` / `email_send` *(approval-gated)*.
- `calendar_list` / `calendar_propose_event` *(approval-gated)*.

---

## 7. Phased Implementation Roadmap

Each stage ships standalone value without requiring later stages:

### Stage 1 — Smooth Coding + Mobile Foundation *(Current v1/v2 work)*
- Complete `pi-modulator` trial on `~/.pi-worker` ([`../herdr-multiplexer-v2/TRIAL-pi-modulator-worker.md`](../herdr-multiplexer-v2/TRIAL-pi-modulator-worker.md)).
- Complete the ColliePWA ↔ Pi structured UI bridge ([`../herdr-multiplexer-v2/DESIGN-collie-pi-ui-bridge.md`](../herdr-multiplexer-v2/DESIGN-collie-pi-ui-bridge.md)) so coding approvals and `ask-user-question` prompts are smooth 1-tap mobile cards.

### Stage 2 — Always-On Master Agent Core (`pi-durable`)
- Stand up a single `pi-durable` service on the server under `systemd` with SQLite persistence.
- Author `PERSONA.md` (warm, approachable tone, brevity, quiet hours, proactivity rules) and
  initialize the git-tracked **OKF v0.3** memory bundle (`~/.master-agent/memory/`, adopting
  `okf-generate` / `okf-consume` skills) + SQLite multilingual hybrid index (`sqlite-vec` +
  FTS5 trigram + RRF).
- Connect a mobile chat surface (**Telegram bot** for casual companion UX + voice notes, and
  optionally **ColliePWA `durable` source** so it appears beside coding panes).
- Migrate multi-day watches (replacing `pi-until` long-alarm workarounds) to `pi-durable`'s
  native SQLite scheduler.
- Implement the SQLite `audit_log` and `/audit` + `/pause` commands.

### Stage 3 — Coding Stack Delegation & Proactive Coding Digests
- Expose the 4 typed Herdr supervision tools (`list_coding_sessions`, `launch_project_orch`,
  `read_orch_status`, `message_orch`).
- Add a lightweight watcher that notifies the Master Agent when a `pi-orch` session finishes a
  milestone or blocks on `NEEDS_INPUT`, so it can message you naturally and relay your answer.

### Stage 4 — Personal Connectors & Proactive Daily Routines
- **Step 4a (Zero-risk start):** Dedicated agent email alias ("Muse Mail" pattern) + read-only
  calendar feed → morning briefing (today's schedule + forwarded items + overnight coding
  progress).
- **Step 4b (Primary inbox triage):** Read-only primary email connector with quarantined
  tool-less summarization + draft-only reply creation.
- **Step 4c (Sentinel-gated writes):** Add host-side Security Sentinel (scoped approvals +
  System One check) to unlock 1-tap approved `email_send` and `calendar_propose_event`.
- **Step 4d (Optional):** On-demand live browser takeover (noVNC / stream over private access)
  and agent-scaffolded custom connectors delegated through `pi-orch`.
