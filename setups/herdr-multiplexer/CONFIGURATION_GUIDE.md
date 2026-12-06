# Herdr + Pi Configuration Guide

This guide records the herdr agent multiplexer setup with the Pi coding agent, step by step.

> **Recording status: in progress.** The setup runs on a **different machine** from the one that
> hosts this repository. Steps are recorded as executed on the target machine. Outputs marked
> *pending* were not yet reported. Do not assume the WSL2 environment of the archived
> [pi-single-agent](../pi-single-agent/CONFIGURATION_GUIDE.md) record applies here.

**Target environment:** Debian GNU/Linux 12 (bookworm), x86_64, on a NucBox M6 mini PC
(hostname `minecraft-wino`, working as `root`).

---

## 0. Record the target environment

Reported from the target machine on 2026-12-06 (`neofetch`, `pi --version`):

| Item | Value |
|---|---|
| OS / distro + version | Debian GNU/Linux 12 (bookworm) |
| Host | NucBox M6 Version 1.0 (hostname `minecraft-wino`), AMD Ryzen 5 6600H |
| Kernel | 6.1.0-26-amd64 |
| Architecture (`uname -m`) | x86_64 |
| Shell | bash 5.2.15 |
| User | `root` (home `/root`, so the herdr binary lands in `/root/.local/bin`) |
| Node.js / npm versions (`node --version`, `npm --version`) | *pending* |
| Existing pi install? | Yes — `pi --version` reports **1.8.0** (the 1.x line, not the npm 0.73.1 package) |

The herdr installer supports Linux and macOS on x86_64 and aarch64. It rejects other platforms.
Debian 12 x86_64 is a supported target.

---

## 1. Install Herdr and Pi

Run on the target machine:

```bash
# Install Herdr
curl -fsSL https://herdr.dev/install.sh | sh

# Install Pi coding agent (if not already installed)
npm install -g @mariozechner/pi-coding-agent
```

What the herdr installer does (read from `https://herdr.dev/install.sh` on 2026-12-06):

- Detects OS and architecture. It supports Linux and macOS, x86_64 and aarch64.
- Fetches the release manifest from `https://herdr.dev/latest.json` and verifies the download
  against its SHA-256.
- Installs the `herdr` binary to `~/.local/bin/herdr`. Set `HERDR_INSTALL_DIR` to override the
  directory.

### Verify

Reported from the target machine on 2026-12-06:

```bash
herdr --version
pi --version
```

| Check | Output |
|---|---|
| `herdr --version` | `herdr 0.9.5` |
| `pi --version` | `1.8.0` |

If `herdr: command not found` appears, check that `~/.local/bin` is on `PATH`:

```bash
echo "$PATH" | tr ':' '\n' | grep -F "$HOME/.local/bin"
```

If the line is missing, add it to the shell profile. For bash:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
```

> **Version note (registry check, 2026-12-06).** The npm package `@mariozechner/pi-coding-agent`
> publishes `0.73.1` as latest (last modified 2026-05-07). The `pi.dev` curl installer ships the
> newer 1.x line (`@earendil-works/pi-coding-agent`, `1.8.0` at check time). The target machine
> reports `pi --version` = **1.8.0**, so an existing 1.x install already satisfied the
> "if not already installed" condition. How that copy was installed (`which pi`) is *pending*;
> record it if the npm 0.73.1 package ever gets installed alongside, because `PATH` order then
> decides which `pi` runs.

---

*Last updated: 2026-12-06 — step 0 filled from `neofetch` on the target machine (Debian 12
bookworm, x86_64, NucBox M6, root). Step 1 verify outputs recorded: herdr 0.9.5, pi 1.8.0.
Node/npm versions and the pi install path (`which pi`) are pending.*

*Earlier (2026-12-06) — guide started. Step 1 (install Herdr + Pi) recorded as reported for the
target machine; installer behaviour read from the published install script.*
