# Research: Cookie Walls, Logins, and Human Intervention on a Headless Server

**Date:** 2026-12-06 · **Question:** the home server is headless — how should the pi + agent-browser
+ herdr setup handle sites that need cookies, logins, CAPTCHAs, 2FA, or a human in the loop?
**Status:** research; nothing applied to the target yet.

Evidence base: agent-browser docs (agent-browser.dev, fetched 2026-12-06) and the installed
pi-web-access 0.48.0 README/source on the recording machine; community projects linked below.
The target is Debian 12, currently administered as `root` — see §8 for why that matters here.

---

## TL;DR

- The proven community pattern is **"human-grade login, machine-grade driving"**: run a **real,
  headed Chrome on a virtual display (Xvfb)** with a **persistent profile**, expose CDP on
  **loopback only**, and let the agent attach to it. You log in **once by hand** through noVNC
  (SSH tunnel or Tailscale, works from a phone); the agent reuses that session forever after.
- **agent-browser already supports every piece**: `connect <port>` / `--cdp` attach,
  `--auto-connect`, persistent `--profile`, `--session` + `--restore` auto-persistence,
  `state save/load` cookie bridges (AES-256-GCM optional), an auth vault that keeps passwords
  out of LLM context, and `--pin-tab` so **several herdr agents can share one logged-in Chrome**,
  each in its own tab.
- Your home server has a **residential IP** — a real advantage over VPS/datacenter setups: far
  fewer bot walls. Most CAPTCHA problems disappear with a human-once login + persistent profile.
- **Human intervention stays possible mid-run**: herdr marks the agent `blocked`, you open noVNC
  from your phone, solve the CAPTCHA/2FA **in the same browser the agent is driving**, hand it
  back. No restart, no lost session.
- Do **not** build on the reverse pattern (server agent driving your laptop's Chrome over
  `ssh -R`): it dies when the lid closes and hands the server your entire digital life (§7).

---

## 1. The recommended architecture

```text
 Home server (Debian 12)
 ┌────────────────────────────────────────────────────────────┐
 │  Xvfb :99  ──  real Chrome (headed, persistent profile)    │
 │                    │ CDP 127.0.0.1:9222 (loopback only!)   │
 │                    ├── agent-browser connect 9222          │
 │                    │     ├─ orchestrator session (tab 1)   │
 │                    │     └─ worker sessions (--pin-tab)    │
 │                    │                                       │
 │  x11vnc 127.0.0.1:5900 → noVNC 127.0.0.1:6080              │
 └────────────────────│───────────────────────────────────────┘
                      │ SSH -L tunnel or Tailscale (encrypted, private)
              your laptop / phone browser → noVNC page
              (log in once, solve CAPTCHAs, approve 2FA)
```

Properties that make this work:

1. **Headed, not headless.** A real Chrome window on a virtual display renders like a desktop
   browser: no `HeadlessChrome` UA, WebGL present, `navigator.webdriver` avoidable. Sites see a
   person at a Linux desktop (worker-chrome's pitch; the same reason gemini-web-mcp uses
   Xvfb+noVNC for Google sign-in).
2. **Persistent profile.** Cookies, localStorage, IndexedDB, service workers survive restarts
   and reboots. Logins are a one-time cost per site, not per session.
3. **One browser, many agents.** CDP attach + `--session <name> --pin-tab` gives each herdr pane
   its own tab in the shared logged-in profile. Pins are strict: another session cannot steal a
   pinned tab (`tab_locked`), a closed pinned tab errors (`tab_gone`) instead of silently acting
   on someone else's tab. Use `tab keep live` if a background pinned tab gets timer-throttled.
4. **Human side-door.** noVNC shows the *same* browser. Whatever you do by hand — login, CAPTCHA,
   2FA, consent dialog — lands in the profile the agents use.

## 2. What agent-browser already gives you (verified from docs)

| Need | Feature | Commands / flags |
|---|---|---|
| Attach to the shared Chrome | CDP mode | `agent-browser connect 9222` (sticky until `close`), `--cdp <port\|ws-url>`, `AGENT_BROWSER_CDP` |
| Zero-config attach | Auto-connect | `--auto-connect` / `AGENT_BROWSER_AUTO_CONNECT=1` (reads `DevToolsActivePort`, probes 9222/9229; Chrome 144+ shows a one-time approval prompt) |
| Persistent logins for agent-launched browsers | Profiles | `--profile <dir>` / `AGENT_BROWSER_PROFILE` |
| Survive daemon/browser restarts | Session restore | `--session <stable-id> --restore` (auto save/load cookies+storage) |
| Import an existing login | State bridge | `agent-browser --auto-connect state save ./auth.json` on the logged-in Chrome → `--state ./auth.json` or `state load` elsewhere |
| Keep state files safe | Encryption + expiry | `AGENT_BROWSER_ENCRYPTION_KEY` (64-hex, AES-256-GCM, `.json.enc`), `AGENT_BROWSER_STATE_EXPIRE_DAYS` |
| Password logins without exposing secrets | Auth vault | `echo "pass" \| agent-browser auth save <name> --url ... --username ... --password-stdin`; `auth login <name>`; passwords never enter LLM context |
| Token/API sites | Origin-scoped headers | `--headers '{"Authorization":"Bearer ..."}'` (sent only to that origin) |
| Multi-agent sharing | Tab pinning | `--session worker-1 --cdp 9222 --pin-tab` |
| Fine-grained cookies | Direct manipulation | `cookies`, `storage set`, `state` commands |
| Hardening | Policies | `allowedDomains`, `actionPolicy`, `--confirm-actions` (60 s auto-deny), `--content-boundaries` against prompt injection |
| Extensibility | Plugins | credential providers, stealth launch-mutators, even `captcha.solve` capability — gated by policy; third-party code, review first |
| Fallback browsers | Cloud providers | `-p browserbase\|browserless\|kernel\|...` (see §7 trade-offs) |

Also relevant: pi's own `/browser-auth <url>` flow (pi-agent-browser-native) shares an interactive
login into the agent's browser — on a headless box that interactive step happens through noVNC.

## 3. What pi-web-access adds (verified from the installed 0.48.0)

- **`authFetch` profiles**: `fetch_content` with `auth: "<profile>"` fetches using **local Chrome
  cookies** for configured hosts (`web-search.json`, `allowBrowserCookies: true`). HTTPS-only,
  host-scoped, never sends cookies to hosted extraction providers. Once the server runs a real
  Chrome with a profile (§1), this works for cookie-walled pages *without* a browser round-trip.
- **`browserCookies` preset**: choose which browser/profile the Gemini-web cookie path reads.
  This also re-opens the **Gemini web cookie route** from the earlier video-fetch detour — a
  logged-in Chrome profile on the server satisfies it (region limits on the consumer Gemini app
  still apply to your account; the mechanism itself stops being the blocker).
- **`fetchContent.curl` + curl-impersonate**: browser-like TLS fingerprints for plain fetches
  that block Node's fetch — a cheap anti-bot measure below the browser layer.
- **`proxy` / `lockProxy`**: route tool traffic through a proxy if you ever need a different
  egress IP (home residential IP is usually the *better* one — see §7).

## 4. One-time login and mid-run intervention playbook

**Initial setup (per site):**

1. From your laptop: `ssh -N -L 6080:127.0.0.1:6080 root@<server>` (or Tailscale). Replace
   `<server>` with the target machine's hostname or address.
2. Open `http://localhost:6080/vnc.html`, log into the site in the server's Chrome, complete
   2FA/CAPTCHA by hand.
3. Done — the profile keeps the session. Optionally disable noVNC until needed again.

**When an agent hits a wall mid-run:**

1. Detection: the frontend-visual-loop discipline (screenshot + console) shows the wall;
   pi-web-access returns consent/bot-wall errors; herdr marks the pane `blocked` when a dialog
   is on screen.
2. Notification: herdr's blocked-state rollup/notification tells you which pane needs you.
3. Intervention: open noVNC (phone works), solve the challenge **in the same browser**, return.
4. Resume: answer the agent's dialog or re-prompt; the session and cookies are intact.

**When cookies expire:** re-login via noVNC (minutes), or import fresh state from your laptop
(§5). Prefer sites' "remember me" / long-lived sessions where offered.

## 5. Cookie bridge: laptop → server

agent-browser's documented import flow, adapted:

```bash
# On the laptop (Chrome 146+: chrome://inspect/#remote-debugging, or launch with the port):
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-debug-profile"
# log in to the target site(s) in that window, then:
agent-browser --auto-connect state save ./site-auth.json

# Copy to the server (encrypted variant: set AGENT_BROWSER_ENCRYPTION_KEY on both sides):
scp site-auth.json <server>:~/.agent-browser-imports/

# On the server, load into the shared browser session:
agent-browser --cdp 9222 state load ~/.agent-browser-imports/site-auth.json
```

Caveats (documented or observed in the sources):

- State files hold **session tokens in plaintext** unless encrypted — gitignore, delete after
  use, never commit (this repo's `.gitignore` already excludes `auth.json` patterns).
- Some providers **bind sessions to IP/device**; a cookie minted on your laptop may be rejected
  on the server. Same-home-IP helps; Google-family cookies also rotate (`__Secure-1PSIDTS`).
- `state load` skips origins that redirect away or fail to load (`skippedOrigins`) — verify the
  login actually took effect with a screenshot.
- This is the same mechanism behind the Windows-cookie-dump failure (archived guide changelog,
  2026-12-06): the bridge must go through a live browser's CDP, not the encrypted cookie database.

## 6. Security essentials (non-negotiable on a shared home box)

- **CDP has no authentication.** Anyone who reaches port 9222 owns every logged-in session.
  Bind to `127.0.0.1` only; reach it via SSH/Tailscale; never port-forward it publicly.
- noVNC/VNC likewise: loopback + encrypted private transport + VNC password before any wider bind.
- **The logged-in browser is the crown jewels.** Log in only to sites you want agents to act on;
  prefer limited-permission accounts; remember prompt injection from page content is real —
  agent-browser's `allowedDomains`, `--confirm-actions`, and content boundaries exist for this.
- Run the browser + agents as a **dedicated non-root user** (§8), with resource caps if the box
  hosts other services.
- Vault/state encryption keys live in the environment or a root-only file, never in the repo.

## 7. Alternatives and why they lose

| Option | Verdict |
|---|---|
| **Reverse tunnel** (`ssh -R 9222`, server agent drives laptop Chrome) | Fragile and dangerous: tunnel dies on lid-close/wifi switch; browser restart changes target UUIDs; navigation silently detaches sessions; and CDP's lack of auth means the server holds your *whole* logged-in life (dassi.ai write-up). Wrong shape for an always-on home server. |
| **Cloud browsers** (Browserbase, Browserless, Kernel, … via `-p`) | Managed and agent-browser-native, but datacenter IPs draw *more* bot walls, sessions live off-box, and they cost money. Useful as a fallback for scraping-heavy tasks, not for your logged-in daily work. |
| **CAPTCHA-solving services / captcha plugins** | Exist (agent-browser even has a `captcha.solve` plugin capability), but ToS/legal/ethical gray zone and an arms race. With a residential IP + human-once login you rarely need them. Keep as a last resort, gated by policy. |
| **API-first** | The best wall-avoidance is not facing walls: `gh` for GitHub, Exa for search, yt-dlp for video captions, official APIs and RSS where available. Browser only when the site has no API. |
| **Headless-only Chrome for Testing** (agent-browser's default) | Fine for most dev/QA work (your current visual loop). For fingerprint-sensitive sites, attach to real headed Chrome instead — that is exactly what §1 adds. |

## 8. Build sketch for the target (Debian 12) — and the root problem

**Turnkey options** (all implement §1; review before installing):

- [worker-chrome](https://github.com/Aryan-Saini/worker-chrome) — `npm i -g worker-chrome`;
  systemd **user** units for Xvfb + openbox + real Chrome; CDP loopback-only; `expose` for
  Tailscale with source-IP allowlist; RustDesk/VNC for human login; ships an agent skill
  ("open your own tab, never log out"). Needs systemd user lingering.
- [hermes-shared-browser](https://github.com/Marouan-chak/hermes-shared-browser) — minimal
  Xvfb + x11vnc + noVNC wrapper, **integration-tested on Debian 12**; agent-agnostic (any CDP
  client, so agent-browser fits); SSH-tunnel and Tailscale guides.
- [claude-cloud-browser](https://github.com/AndreaAcanfora/claude-cloud-browser) — the full
  hardened recipe (dedicated user, ufw/fail2ban, nftables guard, Tailscale-only noVNC,
  phone-first); Claude-specific but the browser/security layers transfer.

**Manual core** (what all of them do):

```bash
apt install -y xvfb x11vnc novnc websockify openbox google-chrome-stable
# as the dedicated user:
Xvfb :99 -screen 0 1920x1080x24 &
DISPLAY=:99 google-chrome --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 \
  --user-data-dir="$HOME/.chrome-agent-profile" --no-first-run &
x11vnc -display :99 -bind 127.0.0.1 -rfbauth ~/.vnc/passwd &
websockify --web /usr/share/novnc 127.0.0.1:6080 127.0.0.1:5900 &
# agent side:
agent-browser connect 9222
```

**The root problem:** the target is administered as `root`. Chrome refuses its sandbox as root
(`--no-sandbox` workarounds disable a major security layer), and a browser full of your logins
should not run as root on a box that also hosts other services. Create a dedicated user
(e.g. `agent`) for the browser + pi + herdr stack, enable lingering
(`loginctl enable-linger agent`), and keep root for administration only. This matches every
hardened community recipe above.

**herdr fit:** herdr panes run the pi agents; each worker's agent-browser uses
`--session <worker> --cdp 9222 --pin-tab`. The orchestrator can keep its own session/tab.
Blocked-state notifications route you to noVNC when a wall needs a human.

## 9. Open questions before building

- [ ] Tailscale on the server, or SSH-tunnel-only? (Tailscale makes phone intervention pleasant.)
- [ ] Which sites actually need logins for your workflows? Start with those; don't log in to
      everything "just in case" (crown-jewels minimization).
- [ ] Dedicated `agent` user: migrate pi/herdr config, or run the whole stack fresh under it?
- [ ] Real Chrome vs Chrome for Testing per task: attach defaults for fingerprint-sensitive
      sites, keep CfT for local dev QA.
- [ ] Does the Gemini-web cookie route become worth it on the server once a profile exists
      (given the HK consumer-app region limit)? Re-test after §1 is up.

---

## Sources

- agent-browser docs: [CDP mode](https://agent-browser.dev/cdp-mode) ·
  [Sessions (profiles, state bridge, encryption, vault)](https://agent-browser.dev/sessions) ·
  [Security (threat model, policies, plugins)](https://agent-browser.dev/security)
- pi-web-access 0.48.0 README + source (local install): `authFetch`, `browserCookies`,
  `fetchContent.curl`/curl-impersonate, proxy/lockProxy
- Community: [worker-chrome](https://github.com/Aryan-Saini/worker-chrome) ·
  [hermes-shared-browser](https://github.com/Marouan-chak/hermes-shared-browser) ·
  [claude-cloud-browser](https://github.com/AndreaAcanfora/claude-cloud-browser) ·
  [agent-desktop](https://github.com/sevenseven-tech/agent-desktop) ·
  [gemini-web-mcp](https://github.com/ridloabelian/gemini-web-mcp) ·
  [browser-agent](https://github.com/ahsaanfarooq/browser-agent)
- Reverse-tunnel failure modes: [dassi.ai — VPS agent driving local Chrome](https://www.dassi.ai/blog/vps-agent-control-local-chrome/) ·
  [CDP setup guide (tunnels, Host-header and Origin pitfalls)](https://rudy-dev.ihealth-eng.com/deliverables/chrome-cdp-setup/)
