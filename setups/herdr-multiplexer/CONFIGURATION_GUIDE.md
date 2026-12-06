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
| Node.js / npm versions (`node --version`, `npm --version`) | v24.19.0 / 11.17.0 (nvm install under `/root/.nvm/versions/node/v24.19.0`) |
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
> "if not already installed" condition.

Install path verified on the target (2026-12-06): `which pi` reports `/root/.pi/agent/bin/pi`.
This is the pi.dev curl installer's managed install (`PI_MANAGED_INSTALL_ROOT=/root/.pi/agent/install`).
The npm 0.73.1 package is not installed. If it ever gets installed alongside, `PATH` order
decides which `pi` runs.

### Herdr integration extension (observed)

Herdr installs a managed pi extension at `~/.pi/agent/extensions/herdr-agent-state.ts`
(integration `pi`, version 9 at check time). It reports pane and session state to herdr over
the herdr socket. Herdr overwrites this file on update. Do not edit it; add custom hooks beside it.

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
   On the target, the stored provider ID is **`qwen-token-plan-individual`** (individual plan
   variant). `auth.json` and `PI_PROVIDER` both show this ID.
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

| Check | How | Output (verified on the target, 2026-12-06) |
|---|---|---|
| Model available | `/model` — pick a model from the plan | Default: `qwen3.8-max`. Enabled: `qwen4-max`, `qwen3.8-flash`, `deepseek-v4.1-flash-1017` (all under `qwen-token-plan-individual`) |
| End-to-end reply | Send a short test prompt | Verified. The agent replies under herdr; the recording session runs `qwen4-max` with reasoning level `high` |

---

## 3. Git and GitHub CLI with SSH auth (supporting)

Done on the target on 2026-12-06, following the standard ed25519 + `gh` flow. Supporting
infrastructure for agent work — not the core of this setup. Native Linux SSH replaces the archived
setup's [WSL → Windows GCM borrowing](../pi-single-agent/CONFIGURATION_GUIDE.md#git-push-auth-under-wsl).

```bash
# identity (GitHub noreply email keeps the personal address private)
git config --global user.name "Your Name"
git config --global user.email "your_email@example.com"
git config --global init.defaultBranch main

# ed25519 key -> agent -> GitHub (Settings > SSH and GPG keys > New SSH key)
ssh-keygen -t ed25519 -C "your_email@example.com"
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub
ssh -T git@github.com        # expect: Hi <username>! You've successfully authenticated...

# GitHub CLI (Debian bookworm ships gh 2.23.0)
apt update && apt install gh -y
gh auth login                # GitHub.com -> SSH -> skip key upload (already added)
```

Target caveats (root, headless):

- No `sudo` needed.
- `gh auth login` cannot open a browser. Method used: **token** (scopes: `repo`, `read:org`,
  `admin:public_key`). Git operations use the SSH protocol.
- The SSH key is passphrase-protected. A session `ssh-agent` holds the unlocked key
  (`ssh-add` was run once). No persistence snippet exists in the shell profiles. After a
  reboot, run `eval "$(ssh-agent -s)"` and `ssh-add ~/.ssh/id_ed25519` again.
- Never record the private key or passphrase in this repo.

**Config notes (2026-12-06).** The global config keeps the owner's public email as `user.email`;
this is a deliberate choice, not a gap. `init.defaultBranch` is not set globally; the repo's
`main` branch already exists. Do not paste the email address itself into this repo's files.

### Verify

Reported from the target machine on 2026-12-06:

| Check | Output |
|---|---|
| `git --version` | `git version 2.39.5` |
| `gh --version` | `gh version 2.23.0` (Debian bookworm package) |
| `ssh -T git@github.com` | `Hi winocheng! You've successfully authenticated...` |
| `gh auth status` | Logged in to github.com as `winocheng`; git operations use SSH |

---

*Last updated: 2026-12-06 — verified all pending outputs on the target and filled them in:
Node/npm versions, pi install path (managed curl install), provider ID
`qwen-token-plan-individual`, model selection, gh token method, ssh-agent state, and the step 3
verify list. Recorded the herdr integration extension. Noted the git config choices; no
personal address is recorded in this repo.*

*Earlier (2026-12-06) — step 3 condensed to a compact supporting-setup record (commands,
target caveats, verify list). Convention: peripheral steps stay short; the guide's main line is
herdr + pi multiplexing.*

*Earlier (2026-12-06) — step 3 recorded: git identity, ed25519 SSH key, gh install and login,
as reported for the headless root target. Debian bookworm gh package (2.23.0) checked on
packages.debian.org.*

*Earlier (2026-12-06) — step 2 recorded: native Qwen coding plan login (`qwen-token-plan`),
no extension. Provider facts read from the pi 1.8.0 source. Selected model and test reply pending.*

*Earlier (2026-12-06) — step 0 filled from `neofetch` on the target machine (Debian 12
bookworm, x86_64, NucBox M6, root). Step 1 verify outputs recorded: herdr 0.9.5, pi 1.8.0.
Node/npm versions and the pi install path (`which pi`) are pending.*

*Earlier (2026-12-06) — guide started. Step 1 (install Herdr + Pi) recorded as reported for the
target machine; installer behaviour read from the published install script.*
