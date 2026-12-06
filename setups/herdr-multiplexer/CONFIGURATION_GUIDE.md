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

## 2. Log in to Pi with the Qwen Coding Plan API key

Done on the target machine on 2026-12-06: logged in to pi with the **Qwen individual coding plan
API key**. No extension was installed for this — pi 1.8.0 supports the plan natively.

1. Start pi on the target machine:

   ```bash
   pi
   ```

2. Run `/login`.
3. Select the Qwen coding plan provider. Pi 1.8.0 ships it natively as `qwen-token-plan`
   (international) and `qwen-token-plan-cn` (China endpoint). Exact menu label: *pending*.
4. Paste the individual coding plan API key.

Native provider facts (read from the pi 1.8.0 source, 2026-12-06):

| Item | Value |
|---|---|
| Provider IDs | `qwen-token-plan`, `qwen-token-plan-cn` |
| API | `openai-completions` |
| Base URL (international) | `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1` |
| Example models | coder/flash/plus rows, up to 1M context; some rows accept image input |

> **Difference from the archived setup.** The [pi-single-agent](../pi-single-agent/CONFIGURATION_GUIDE.md)
> record needed the `pi-alibaba-models` fork for Coding Plan login. Pi 1.8.0 does not: the plan
> provider is built in. Do not install the fork here unless a later step needs its extra tools.

> **Keep the key out of this repo.** Pi stores credentials in `auth.json` under the agent dir
> (`/root/.pi/agent/auth.json` on the target). Never paste the key into guides, configs, or commits.

### Verify

Run on the target machine and record the outputs here:

| Check | How | Output |
|---|---|---|
| Model available | `/model` — pick a model from the plan | *pending — which model was selected* |
| End-to-end reply | Send a short test prompt | *pending* |

---

## 3. Set up Git and GitHub CLI with SSH auth

Done on the target machine on 2026-12-06: git identity, an ed25519 SSH key for GitHub, and the
GitHub CLI (`gh`), following the standard SSH + gh flow. Two target-specific adaptations apply:

- The session runs as `root`, so no `sudo` is needed.
- The box is headless (SSH session, no browser). `gh auth login` cannot open a browser locally;
  use the device-code flow or paste a token. Which one was used: *pending*.

> **Difference from the archived setup.** The [pi-single-agent](../pi-single-agent/CONFIGURATION_GUIDE.md#git-push-auth-under-wsl)
> record borrowed Windows Git Credential Manager under WSL. A native Linux box needs none of that:
> SSH keys handle git operations directly.

### 3.1 Configure the git identity

```bash
git config --global user.name "Your Name"
git config --global user.email "your_email@example.com"
git config --global init.defaultBranch main
```

Use the GitHub `noreply` email (GitHub > Settings > Emails) to keep the personal address out of
commit history. Values actually set: *pending* (`git config --global --list`).

### 3.2 Generate an ed25519 SSH key and register it

```bash
ssh-keygen -t ed25519 -C "your_email@example.com"
```

Accept the default path (`/root/.ssh/id_ed25519` on the target). A passphrase encrypts the private
key on disk; whether one was set: *pending*. Never record the passphrase or the private key here.

Add the key to the SSH agent:

```bash
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
```

> **Headless note.** Desktop environments auto-manage `ssh-agent`. A headless server does not:
> the agent dies with the login session unless a shell-profile snippet or a systemd user service
> restarts it. What was done on the target for persistence: *pending*.

Copy the public key:

```bash
cat ~/.ssh/id_ed25519.pub
```

Add it on GitHub.com > **Settings** > **SSH and GPG keys** > **New SSH key**. Give it a descriptive
title (for example, the hostname `minecraft-wino`). Paste the full line starting with `ssh-ed25519`.

Verify the connection:

```bash
ssh -T git@github.com
```

Type `yes` to trust GitHub's host fingerprint. Expected output:
`Hi <username>! You've successfully authenticated...`. Actual output: *pending*.

### 3.3 Install and authenticate the GitHub CLI

Debian 12 ships `gh` in its own repositories (bookworm package: **2.23.0**, checked on
packages.debian.org on 2026-12-06). GitHub's own apt repo serves newer releases if needed.

```bash
apt update && apt install gh -y
```

Then run the login wizard:

```bash
gh auth login
```

Choices in the wizard:

1. Account: **GitHub.com**
2. Preferred protocol for git operations: **SSH**
3. Upload the public key: select `~/.ssh/id_ed25519.pub`, or skip if step 3.2 already added it
4. Authenticate: **Login with a web browser** on a desktop. On this headless box, use the
   device-code flow (enter the one-time code at github.com/login/device on any other device) or
   paste a token. Method used: *pending*.

### Verify

Run on the target machine and record the outputs here:

| Check | Command | Output |
|---|---|---|
| Git version | `git --version` | *pending* |
| gh version | `gh --version` | *pending* |
| SSH auth to GitHub | `ssh -T git@github.com` | *pending* |
| gh auth state | `gh auth status` | *pending* |

---

*Last updated: 2026-12-06 — step 3 recorded: git identity, ed25519 SSH key, gh install and login,
as reported for the headless root target. Debian bookworm gh package (2.23.0) checked on
packages.debian.org. Identity values, passphrase choice, agent persistence, gh login method, and
verify outputs pending.*

*Earlier (2026-12-06) — step 2 recorded: native Qwen coding plan login (`qwen-token-plan`),
no extension. Provider facts read from the pi 1.8.0 source. Selected model and test reply pending.*

*Earlier (2026-12-06) — step 0 filled from `neofetch` on the target machine (Debian 12
bookworm, x86_64, NucBox M6, root). Step 1 verify outputs recorded: herdr 0.9.5, pi 1.8.0.
Node/npm versions and the pi install path (`which pi`) are pending.*

*Earlier (2026-12-06) — guide started. Step 1 (install Herdr + Pi) recorded as reported for the
target machine; installer behaviour read from the published install script.*
