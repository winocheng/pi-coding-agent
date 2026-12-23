# Review: ColliePWA ↔ Pi Structured UI Bridge — feasibility & effort

**Reviewed:** 2026-12-23, against installed pi 1.8.0 (`dist/core/extensions/types.d.ts`) and
a fresh shallow clone of `AltanS/collie` (post-1.32.4 main).
**Verdict: feasible and well-scoped.** The core race/cancellation design is supported by
pi's real API; Collie has the needed insertion points. Four corrections are required before
implementation (front door, header-based caller gate, native blocked-status, port).
Estimated effort **≈5.5–9.5 engineer-days** plus recurring rebase maintenance.

## 1. Assumptions verified (evidence)

| Design assumption | Verdict | Evidence |
|---|---|---|
| `ctx.ui.confirm` accepts `{ signal }` and dismisses cleanly | **Confirmed** | `ExtensionUIDialogOptions.signal?: AbortSignal` — "AbortSignal to programmatically dismiss the dialog" (types.d.ts). The `Promise.race` + abort design works as written for `confirm`. |
| `ctx.ui.custom` programmatic close may need `done()` | **Confirmed, and simpler than feared** | `custom(factory)` hands the factory `done(result)`; no signal option. Capture `done` in the component; the component watches the mobile promise and calls `done(mobileAnswer)`; desktop keys call `done(desktopAnswer)`. `custom()` resolves once — **no `Promise.race` needed for the ask kind**. Guard against double-`done`. |
| OSC 7501 blocked hint is "optional" extra work | **Superseded — it is native** | `confirm/select/input` report blocked status via `blockedKind` (defaults `permission`/`question`); `custom` options include `blocked?: {...}` — "Report pi as blocked on user input (OSC 7501)… Overlays report it until `done()` is called". Use `options.blocked` for the ask widget; drop manual OSC emission. This also fixes pane badges, Collie waiting-sort, and push eligibility. |
| Collie backend insertion points exist | **Confirmed** | `bridge/server.ts`: route table, WebSocket broadcast, and a loopback-peer gate (~line 3670, "non-loopback peer rejected") whose comments already reason about loopback-bound listeners behind an operator front door. `bridge/push.ts`: topic helpers (`paneTopic(tag)`), payload builders — the push hook is a call, not new infrastructure. |
| Collie frontend insertion points exist | **Confirmed** | `web/src/components/pane-*` family, Tailwind + shadcn primitives. Exact pane-view mount file to pin in Phase 0; the component family is there. |
| TTL + PID liveness reaping of orphaned prompts | **Sound** | Same-host `process.kill(pid, 0)` is valid; bounded TTL covers SIGKILL gaps. |
| Workers stay non-interactive | **Matches our setup** | Workers escalate via `STATUS: NEEDS_INPUT`; the orchestrator's relay ask is covered by the orchestrator-profile install. |

## 2. Corrections required before implementation

1. **Front door is Cloudflare Tunnel + Access, not `tailscale serve`** (guide §19). The
   extension→bridge side-channel is door-agnostic and unaffected. But the design's security
   section must be rewritten for our deployment:
   - Phone-facing routes (`GET /api/pi-prompts`, `POST …/respond`) ride Collie's normal
     gates: Access JWT verification **and** pairing token, like every `/api` route.
   - Extension-facing routes (`POST /api/pi-prompts`, `DELETE …`) must reject any request
     carrying `Cf-*` or forwarding headers (Collie's local-caller definition). **Binding to
     127.0.0.1 alone cannot distinguish caller**: `cloudflared` runs on this host, so phone
     traffic arrives from loopback. The optional `COLLIE_BRIDGE_TOKEN` stays as
     defense-in-depth.
2. **Port**: the example `4190` is not Collie's bridge port; ours serves `8787`
   (`COLLIE_PORT`). Use the real port in `COLLIE_BRIDGE_URL`.
3. **Blocked status**: use native `options.blocked` (ask) and default `blockedKind`
   (confirm) instead of a hand-rolled OSC 7501 hint; make it mandatory for the ask kind so
   the pane shows "needs you" and Collie sorts/pushes correctly.
4. **Phase 0 addition**: test stock Collie's behavior for `ctx.ui.confirm` at our pane
   width (247 columns; §21 recorded 8 unreadable modal reads vs 1 question). Stock may
   already lift native pi confirms into cards but not push; this sizes how much of the
   `confirm` kind the fork must own. The `ask` kind (custom widget) is invisible to the
   screen reader and unambiguously needs the bridge.

## 3. Scope refinements

- **Ask extension**: prefer a lean owned replacement over forking the npm package
  `@juicesharp/rpiv-ask-user-question` — preserve the exact tool name/schema and desktop
  shortcuts (arrows + `n` note); no upstream repo fork needed for this piece.
- **Push dedupe**: when native blocked-status makes Collie's own waiting-push fire *and*
  the bridge pushes, the phone gets two notifications. Dedupe by prompt id/pane in the
  bridge push hook.
- **Double-`done` guard** in the custom component (desktop key and mobile tap racing).
- Keep the two-new-files + minimal-glue fork shape; it is the right rebase strategy.

## 4. Effort estimate

Assumes one engineer comfortable with TS/Bun/React, phone available for touch tests.

| Phase | Estimate | Notes |
|---|---|---|
| 0 — spike remainder | 0.5 d | This review already verified pi API + Collie insertion points; left: custom-dismiss live test, stock confirm behavior, pane-view mount file |
| 1 — backend side-channel | 1–2 d | Registry + 5 routes + caller gates + push/WS wiring + tests |
| 2 — mobile card UI | 1.5–2.5 d | confirm/ask cards, multi-question stepper, note input, phone ergonomics |
| 3 — bridge helper + guard | 0.5–1 d | ~200-line helper; two guard sites; 50-case decision-guard suite stays green |
| 4 — ask replacement | 1.5–3 d | Largest piece: TUI parity, multi-question, notes, schema parity |
| 5 — e2e + hardening | 1 d | Acceptance matrix incl. Access-gate and offline-fallback checks |
| **Total** | **≈5.5–9.5 d** | Plus ≈0.5–1 d per upstream sync; Collie shipped 1.16→1.32 in ~2.5 months |

## 5. Risks

- **Upstream drift**: mitigated by isolation; still a recurring cost. Rebase cadence should
  be a deliberate chore, not incidental.
- **Race edge cases**: double-`done`, desktop-wins DELETE vs in-flight mobile tap (respond
  must 404/409 cleanly after DELETE), SIGKILL orphans (TTL+PID covers).
- **Access propagation**: new routes reuse the existing Access app — no new app or policy
  needed; propagation delay only affects first deploy minutes.
- **Notification double-fire** (see §3).

## 6. Recommendation

Proceed. Fold corrections §2 into the design, run the 0.5-day spike remainder, then
Phase 1. The design's central bet — a structured localhost side-channel instead of ANSI
scraping or keystroke macros — is validated by both codebases and by our §21 findings
(stock screen reading is unreliable at desktop pane widths). Rollback stays trivial:
stock Collie reinstall + extensions fall back to TUI-only when the bridge is unreachable.
