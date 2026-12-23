# Design: ColliePWA ↔ Pi Structured Interactive UI Bridge (v2)

**Status:** Proposed design (not yet implemented). Reviewed 2026-12-23 against installed
pi 1.8.0 and current Collie source — see `DESIGN-collie-pi-ui-bridge-REVIEW.md`; review
corrections are folded into this document. **Phase 0 spike completed 2026-12-23** (results
in review §7): dismissal mechanisms, blocked-status contract, and Collie insertion points
verified live. Core development not started (direction undecided).

**Goal:** Deliver native mobile interactive UX (tappable choice cards, note inputs, and one-tap
command approvals with instant push alerts) for custom `pi` TUI extensions while keeping
**stock Herdr** (or any future multiplexer) and **stock `pi`** completely untouched.

---

## 1. Problem & Motivation

Running stock `herdr` + stock `pi` + stock `AltanS/collie` (`ColliePWA`) works well for reading
output and sending text replies from a phone, but breaks down on **custom interactive Pi
extensions**:

1. **`rpiv-ask-user-question` (custom TUI widget via `ctx.ui.custom()`):**
   On desktop, navigating options with arrow keys and pressing `n` to attach a note is fast.
   On mobile, ColliePWA does not recognize this widget — forcing a drop back to raw terminal
   mode with awkward arrow-key tapping and cramped line wrapping.
2. **`bash-decision-guard` (`ctx.ui.confirm()`):**
   Pi's confirmation modals keep Herdr's pane status on `working`, so Collie neither fires a
   push notification nor renders native Approve/Block buttons.
3. **Why switching multiplexers (`herdr-core` / `Rex`) alone does not solve this:**
   Native multiplexer mobile apps render PTY bytes, not structured UI. They avoid broken ANSI
   scraping, but still cannot turn a 3-choice + note TUI widget into 3 tappable mobile cards.
4. **Why a structured side-channel in a minimal ColliePWA fork beats both alternatives:**
   - **vs. ANSI scraping in Collie:** zero regex parsing of wrapped terminal text and zero
     fragile keystroke-macro replay (`↓ ↓ n <text> Enter`).
   - **vs. building a standalone Pi mobile PWA from scratch:** keeps 95% of Collie's solved
     plumbing (PWA shell, Web Push, Tailscale serving, voice input, multi-pane dashboard,
     non-Pi shell access, and experimental Zellij / Rex / `herdr-core` / tmux adapters).

---

## 2. Architecture Overview

Stock `herdr` and stock `pi` remain unmodified. A lightweight **localhost structured
side-channel** connects only the interactive Pi extensions directly to Collie's Bun bridge:

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Linux host (headless server)                                              │
│                                                                           │
│  Stock Multiplexer (Herdr TUI today; swappable to Zellij / Rex / hc)      │
│  └── Pane ($HERDR_PANE_ID)                                                │
│       └── Stock `pi` process (`pi` or `pi-orch`)                          │
│            ├── Non-interactive extensions (UNTOUCHED: pi-until,           │
│            │     role-guard, rpiv-todo, pi-agent-browser-native, ...)     │
│            └── Interactive extensions (bridge-enabled):                   │
│                 ├── bash-decision-guard.ts  (owned)                       │
│                 └── ask-user-question       (forked / custom)             │
│                       │                                                   │
│                       │ 1. Open normal TUI dialog (desktop keyboard)      │
│                       │ 2. POST structured JSON to localhost side-channel │
│                       ▼                                                   │
│  Minimal Fork of ColliePWA (Bun bridge + React/Tailwind/shadcn PWA)       │
│  ├── Localhost-only Pi Prompt API (/api/pi-prompts/*)                     │
│  ├── Triggers existing Collie Web Push immediately                        │
│  └── Serves PWA over the operator's front door (today: Cloudflare Tunnel + Access) │
└───────────────────────────────────────┬───────────────────────────────────┘
                                        │ HTTPS / WebSocket (Cloudflare Tunnel + Access)
                                        ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Phone (ColliePWA)                                                         │
│  • Receives push alert ("Waiting for choice" / "Approve bash command?")   │
│  • Renders native shadcn cards:                                           │
│      - `confirm`: command preview + score + [Allow] [Block]               │
│      - `ask`:     3 tappable option cards + optional note box + [Submit]  │
│  • Tap resolves the pending prompt → Pi extension aborts TUI dialog &     │
│    returns the structured answer directly to Pi (zero PTY keystrokes)     │
└───────────────────────────────────────────────────────────────────────────┘
```

### Component Ownership Summary

| Layer | Status | Maintenance Surface |
|---|---|---|
| Multiplexer (`herdr`, future `zellij` / `rex` / `hc`) | **Stock** | None |
| Coding agent (`pi`) | **Stock** | None |
| Non-interactive Pi extensions (`role-guard`, `pi-until`, `rpiv-todo`, etc.) | **Stock / existing** | None |
| `bash-decision-guard.ts` | **Already owned** | Small wrapper around `ctx.ui.confirm()` |
| `ask-user-question` extension | **Forked / replaced** | Single interactive tool extension |
| `ColliePWA` (`AltanS/collie`) | **Minimal fork** | 1 backend module + 1 frontend card component |

---

## 3. Side-Channel Protocol & Runtime Behavior

### 3.1 Configuration & Pane Correlation

Extensions opt in via environment variables (no-op if unset or if Collie is unreachable):

| Variable | Example / Default | Purpose |
|---|---|---|
| `COLLIE_BRIDGE_URL` | `http://127.0.0.1:8787` | Localhost URL of Collie's Bun bridge (Collie's real default port; `COLLIE_PORT` overrides) |
| `COLLIE_BRIDGE_TOKEN` | random hex in `~/.config/collie/bridge-token` | Optional shared secret for local `/api/pi-prompts` calls |

**Pane correlation:** When posting a prompt, the Pi extension attaches pane metadata so Collie
binds the card to the exact pane in its UI:
- Primary key: multiplexer pane env var (`HERDR_PANE_ID`, `ZELLIJ_PANE_ID`, `REX_BLOCK`, or `TMUX_PANE`).
- Fallback metadata: `{ cwd, pid, profile }` (`pi` vs `pi-orch`) so Collie can still surface the
  prompt in a global "Pending Prompts" banner even if a pane ID cannot be matched.

### 3.2 Prompt Schema (v1 of the Bridge)

Keep the schema strictly limited to two structured prompt kinds:

1. **`confirm` (for `bash-decision-guard`):**
   ```json
   {
     "id": "uuid",
     "paneId": "pane-123",
     "cwd": "/workspace/my-project",
     "kind": "confirm",
     "title": "Approve bash command? [score 3.1, conf 0.88]",
     "body": "git push --force origin feature",
     "meta": { "source": "bash-decision-guard", "score": 3.1 },
     "confirmLabel": "Allow",
     "cancelLabel": "Block"
   }
   ```
   Response: `{ "approved": true | false }`

2. **`ask` (for `ask-user-question`):**
   ```json
   {
     "id": "uuid",
     "paneId": "pane-123",
     "cwd": "/workspace/my-project",
     "kind": "ask",
     "questions": [
       {
         "id": "q1",
         "header": "Auth strategy",
         "prompt": "Which authentication flow should we implement?",
         "multiSelect": false,
         "allowNote": true,
         "allowCustom": true,
         "options": [
           { "id": "opt1", "label": "JWT", "description": "Stateless bearer tokens" },
           { "id": "opt2", "label": "Session cookie", "description": "HttpOnly server sessions" },
           { "id": "opt3", "label": "API key", "description": "Static header token" }
         ]
       }
     ]
   }
   ```
   Response:
   ```json
   {
     "answers": [
       { "questionId": "q1", "selectedIds": ["opt2"], "customText": "", "note": "Use 7d TTL" }
     ]
   }
   ```

### 3.3 HTTP Endpoints on Collie's Bun Bridge

Caller gates (deployment: Cloudflare Tunnel + Access, herdr-multiplexer guide §19 — not
Tailscale). `cloudflared` runs on this host, so **phone traffic arrives from loopback**;
bind address alone cannot distinguish callers. Use Collie's local-caller definition:

- **Extension-facing** (`POST /api/pi-prompts`, `DELETE …`): accept only true local callers
  (loopback peer **and** no `Cf-*` / forwarding headers); reject anything else. Optional
  `COLLIE_BRIDGE_TOKEN` header check as defense-in-depth.
- **Phone-facing** (`GET /api/pi-prompts`, `POST …/respond`): ride Collie's normal gates —
  Access JWT verification **and** the pairing token, like every other `/api` route.

Endpoints:

- `POST /api/pi-prompts` — Extension registers an active prompt and holds the request open
  (or receives an `id` and waits on `GET /api/pi-prompts/:id/wait` via long-poll / SSE).
  Collie stores the prompt in memory, broadcasts a state update over its existing PWA
  WebSocket, and triggers Collie's existing Web Push notification.
- `GET /api/pi-prompts` — Returns currently active prompts (used when the phone opens or
  reconnects to ColliePWA).
- `POST /api/pi-prompts/:id/respond` — Called by the ColliePWA frontend when the user taps a
  card / button. Validates the payload, resolves the waiting extension request, removes the
  prompt, and broadcasts dismissal to all connected mobile clients.
- `DELETE /api/pi-prompts/:id` — Called by the Pi extension when the prompt is answered on the
  desktop TUI, aborted (`Ctrl+C`), or timed out. Immediately clears the mobile card.

### 3.4 Bidirectional Race & Cancellation (Core Invariant)

Neither desktop nor mobile may ever leave the other side stuck:

1. Extension creates an `AbortController` (`ac`) and registers the prompt with Collie
   (non-fatal if Collie is down — logs nothing noisy and falls back silently to TUI-only).
2. Extension launches **both** in parallel:
   - **`confirm` (race):** `ctx.ui.confirm(..., { signal: ac.signal })` vs the mobile wait;
     pi dismisses the dialog natively on abort (`ExtensionUIDialogOptions.signal`).
   - **`ask` (single resolution path):** `ctx.ui.custom(factory, { blocked: … })` — the
     factory captures `done(result)`; the component watches the mobile promise and calls
     `done(mobileAnswer)`, desktop keys call `done(desktopAnswer)`. `custom()` resolves
     once; guard against double-`done`. No `Promise.race`/signal needed for this kind.
3. **If desktop wins:** `ac.abort()` cancels the mobile wait + fires `DELETE /api/pi-prompts/:id`
   so the card disappears from the phone immediately.
4. **If mobile wins:** `ac.abort()` closes the active TUI modal cleanly, prints a concise
   one-line notice via `ctx.ui.notify("Answered from mobile", "info")`, and returns the
   structured answer directly to the Pi tool/hook.
5. **Cleanup (`finally`):** Always ensures the prompt is deleted from Collie on exit/error so
   stale cards never linger. Note: while the agent is `blocked`, `herdr agent prompt` is
   refused (`agent_blocked`); desktop-side cancel/relay uses pane input
   (`herdr pane send-text`/`send-keys`), and the bridge respond path is unaffected.
6. **Blocked status is native — use it, do not hand-roll OSC:** `confirm`/`select`/`input`
   report OSC 7501 blocked status via `blockedKind` (defaults `permission`/`question`);
   `ctx.ui.custom` takes `options.blocked` ("reports until `done()` is called"). Set it for
   the ask widget so pane badges, Collie waiting-sort, and push eligibility work. Dedupe
   bridge push against Collie's own waiting-push (same pane/prompt id) to avoid double
   notifications.

---

## 4. Expected Scope

### In Scope
- A small, reusable TypeScript helper (`pi-collie-bridge.ts`) shared by interactive Pi
  extensions in this repo.
- Integrating `bash-decision-guard.ts` (`confirm` prompt kind) with the bridge.
- A lean **owned replacement** for `ask-user-question` (preferred over forking the npm
  package `@juicesharp/rpiv-ask-user-question`): preserve the exact tool name/schema and
  desktop shortcuts (arrows + `n` note), with dual TUI + Collie bridge support (`ask` kind:
  single/multi-question, single/multi-select, note field, custom freeform option).
- Forking `AltanS/collie` on a clean feature branch with isolated files:
  - Backend: localhost Pi prompt registry + endpoints + Web Push hook.
  - Frontend: pane overlay / drawer rendering `confirm` and `ask` shadcn cards + global
    pending-prompt badge.
- Deployment & rollback docs so switching between upstream Collie and the fork is trivial.

### Explicitly Out of Scope (Keep the Fork Small)
- Modifying `herdr`, `pi`, or any non-interactive Pi extension.
- ANSI scraping or synthetic keystroke macros for custom TUI widgets.
- Rewriting Collie's chat renderer, terminal emulator, multiplexer adapters, or auth model.
- Supporting arbitrary dynamic `ctx.ui.custom()` widgets from third-party extensions (only the
  explicit `confirm` and `ask` schemas are supported).
- Worker-profile interactive prompts (workers remain non-interactive by design and escalate via
  `STATUS: NEEDS_INPUT` to `pi-orch`).

---

## 5. Step-by-Step Work Plan

### Phase 0 — Feasibility Spike (Before Writing Fork Code)
1. **Verify Pi `AbortSignal` support:** Confirm in the installed `pi` version on the server
   whether `ctx.ui.confirm` and `ctx.ui.custom` accept `{ signal }` and dismiss cleanly when
   aborted programmatically (if `ctx.ui.custom` needs a custom close hook via `done()`, design
   that wrapper up front).
2. **Audit `AltanS/collie` internals:** Inspect the Bun server entry point, WebSocket event
   bus, Web Push trigger function, pane ID model, and React pane view component. Identify the
   exact 2–3 insertion points to minimize future rebase conflicts.

**Exit criterion:** Confirmed TUI programmatic-dismiss mechanism + mapped Collie file paths.
(The 2026-12-23 review already verified: `confirm` signal support, `custom` `done()`
dismissal, native `options.blocked`/`blockedKind`, and `bridge/server.ts` + `bridge/push.ts`
insertion points. Remaining: live dismiss test, stock-Collie confirm behavior at desktop
pane width, and the exact pane-view mount component.)

### Phase 1 — ColliePWA Fork: Backend Side-Channel & Push Wiring
1. Fork `AltanS/collie` and create a clean branch (e.g. `feat/pi-ui-bridge`).
2. Add an isolated backend module (e.g. `server/pi-prompts.ts`) implementing:
   - In-memory prompt store with TTL/cleanup on client disconnect.
   - `POST /api/pi-prompts`, `GET /api/pi-prompts/:id/wait`, `GET /api/pi-prompts`,
     `POST /api/pi-prompts/:id/respond`, `DELETE /api/pi-prompts/:id`.
   - Localhost-only guard + optional `COLLIE_BRIDGE_TOKEN` header check on extension routes.
3. Wire prompt creation into Collie's existing WebSocket broadcast and Web Push dispatcher.
4. Add unit/integration tests for create → respond, create → cancel, and TTL expiry.

**Exit criterion:** `curl` can post a `confirm` or `ask` prompt, trigger a push notification,
and unblock when `POST /api/pi-prompts/:id/respond` is called.

### Phase 2 — ColliePWA Fork: Mobile Card UI
1. Add an isolated frontend component (e.g. `src/components/PiPromptCard.tsx`) using Collie's
   existing Tailwind + shadcn primitives:
   - `confirm` view: title, scrollable monospace command block, risk score badge, prominent
     **Allow** and **Block** buttons.
   - `ask` view: question header/prompt, full-width tappable option cards (supporting single
     and multi-select), "Other…" custom text option, dedicated **"Add note…"** input field,
     multi-question stepper if `questions.length > 1`, and **Submit** button.
2. Mount the card overlay on the active pane view (matching `paneId`, with fallback banner on
   the dashboard if a prompt arrives for an unselected pane).
3. Verify touch ergonomics on an actual phone (no iOS Safari zoom on inputs, clean keyboard
   dismissal, instant card disappearance when cancelled from desktop).

**Exit criterion:** Manual `curl`-injected `confirm` and `ask` prompts render cleanly on phone
and resolve via touch.

### Phase 3 — Shared Pi Bridge Helper & `bash-decision-guard` Integration
1. Create `setups/herdr-multiplexer/files/extensions/lib/pi-collie-bridge.ts` (or a small
   shared module) implementing:
   - Env/pane detection (`COLLIE_BRIDGE_URL`, `HERDR_PANE_ID`, etc.).
   - `raceConfirm(ctx, payload)` and `raceAsk(ctx, payload)` with `AbortController`
     cancellation and silent TUI-only fallback when Collie is offline.
2. Update `bash-decision-guard.ts` to call `raceConfirm` at its two `ctx.ui.confirm` sites
   (System One confirm tier and fallback regex tier).
3. Keep `test-decision-guard.py` passing with zero regressions.

**Exit criterion:** Triggering a score `>= 2.8` command in `pi` / `pi-orch` pops both the
desktop confirm modal and a phone push + Allow/Block card; answering on either side cleanly
dismisses the other.

### Phase 4 — Fork / Replace `ask-user-question`
1. Decide whether to fork `rpiv-ask-user-question` or build a lean owned replacement preserving
   the exact tool name/schema and desktop TUI shortcuts (arrow keys + `n` for note).
2. Wire its interactive render path through `raceAsk(ctx, payload)`.
3. Ensure multi-question calls (e.g. `grill-me` / `openspec-propose` design interviews) work
   smoothly both on desktop and as mobile card steps.
4. Install into `~/.pi/agent` and `~/.pi-orchestrator` (kept out of `~/.pi-worker`).

**Exit criterion:** Running `grill-me` or `openspec-propose` lets you answer multi-option +
note questions natively by tapping cards on mobile, or switch back to desktop mid-session.

### Phase 5 — End-to-End Verification & Operational Hardening
Run a concise acceptance matrix on the target server:
- [ ] **Mobile-wins `confirm`:** Tap Allow/Block on phone → desktop TUI modal closes cleanly,
      command runs or blocks as chosen.
- [ ] **Desktop-wins `confirm`:** Answer with Enter/Escape in terminal (pi confirm keys are
      Enter/Escape/arrows, not y/n) → phone card disappears within 1 s.
- [ ] **Mobile-wins `ask`:** Tap option #2 + type a note on phone → desktop TUI closes cleanly,
      agent receives exact choice + note.
- [ ] **Desktop-wins `ask`:** Choose option + `n` note in terminal → phone card disappears.
- [ ] **Collie offline:** Stop Collie service → both extensions behave identically to stock TUI
      with zero delay or error noise.
- [ ] **Push notification latency:** Phone locked → prompt triggers push within a few seconds.
- [ ] **Security check:** Extension routes reject requests carrying `Cf-*`/forwarding
      headers; phone routes require Access JWT + pairing; Collie stays behind the operator's
      front door (Cloudflare Tunnel + Access today), never an open funnel.

---

## 6. Risks & Design Guardrails

| Risk | Mitigation |
|---|---|
| **`ctx.ui.custom()` programmatic close:** Pi's `ctx.ui.custom` may require passing a `done()` callback rather than only `AbortSignal`. | Verify in Phase 0; if needed, capture `done` inside the custom component and invoke it when the mobile promise resolves. |
| **Upstream Collie drift:** Forking a fast-moving repo can create merge pain. | Keep all custom code in two new files (`server/pi-prompts.ts`, `PiPromptCard.tsx`) with minimal 5–10 line glue edits in upstream files so rebasing stays mechanical. |
| **Duplicate prompts / stale cards after Pi crash (`SIGKILL`):** Extension's `finally` block won't run on hard kill. | Give prompts a bounded TTL + optional PID liveness check (`process.kill(pid, 0)`) in Collie's bridge to auto-reap orphaned prompts. |
| **Future multiplexer migration:** Moving from Herdr TUI to Zellij, Rex, or `herdr-core` later. | Keep pane correlation mux-agnostic (`HERDR_PANE_ID` / `ZELLIJ_PANE_ID` / `REX_BLOCK` / `TMUX_PANE` + `cwd` fallback). The bridge protocol itself has zero Herdr-specific logic. |
| **Double notification:** native blocked-status push + bridge push both fire. | Dedupe by pane/prompt id in the bridge push hook. |
| **Double `done()` / late mobile tap:** desktop key and mobile tap race; tap arrives after DELETE. | Guard `done` once; `respond` returns 404/409 cleanly after DELETE; phone dismisses the card on that response. |
| **Front-door mismatch:** design originally assumed `tailscale serve`. | Deployment is Cloudflare Tunnel + Access (§19); gates per §3.3 (header-based local-caller check, Access+pairing on phone routes). |
| **Command-name collisions across extensions:** observed to break command registration (spike §7). | Bridge helper uses unique command/tool names; confirm pi's duplicate-command loader behavior in Phase 1. |
