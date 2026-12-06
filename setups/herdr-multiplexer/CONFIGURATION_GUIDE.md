# Herdr + Pi Configuration Guide

This guide records the herdr agent multiplexer setup with the Pi coding agent, step by step.

> **Recording status: in progress.** The setup runs on a **different machine** from the one that
> hosts this repository. Steps are recorded as executed on the target machine. Outputs marked
> *pending* were not yet reported. Do not assume the WSL2 environment of the archived
> [pi-single-agent](../pi-single-agent/CONFIGURATION_GUIDE.md) record applies here.

**Target environment:** *pending — record OS, distro/version, and architecture in step 0 below.*

---

## 0. Record the target environment

*Pending.* Fill in before the setup grows:

| Item | Value |
|---|---|
| OS / distro + version | *pending* |
| Architecture (`uname -m`) | *pending* |
| Shell | *pending* |
| Node.js / npm versions (`node --version`, `npm --version`) | *pending* |
| Existing pi install? (`pi --version` before step 1) | *pending* |

The herdr installer supports Linux and macOS on x86_64 and aarch64. It rejects other platforms.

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

Run on the target machine and record the outputs here:

```bash
herdr --version
pi --version
```

| Check | Output |
|---|---|
| `herdr --version` | *pending* |
| `pi --version` | *pending* |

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
> newer 1.x line (`@earendil-works/pi-coding-agent`, `1.8.0` at check time). If both installs
> coexist on the target machine, `PATH` order decides which `pi` runs. Record `pi --version` and
> `which pi` so the guide states which copy is in use.

---

*Last updated: 2026-12-06 — guide started. Step 1 (install Herdr + Pi) recorded as reported for the
target machine; installer behaviour read from the published install script. Version outputs and
target environment details are pending.*
