# Configuration guide — Gemini 4 Neon for herdr-multiplexer v2

This guide records the setup step by step. Each step carries a status. A human runs the
cloud steps. An agent does not run OpenTofu against the project.

**Status legend:** ✅ done and verified on this machine · ⏳ pending · ⚠️ warning.

## What this setup creates

OpenTofu creates one identity: the `herdr-gemini-inference` service account. The account
holds `roles/aiplatform.user` and nothing else. OpenTofu writes its JSON key to
`terraform/key/gemini-key.json`. pi reads that key and calls Gemini on Vertex AI.

You create the other identity by hand: the `herdr-v2-terraform` operator account. The
operator runs OpenTofu. The two accounts are not interchangeable. The inference account
cannot create anything. The operator key never goes into pi.

**Project ID handling.** The real GCP project ID never appears in tracked files. It lives
only in `terraform/terraform.tfvars` and inside the gitignored `key/` files. Tracked files
use the placeholder `<project-id>`.

The reference setup (the project clone's `terraform/`) also enables Cloud
Storage and creates an assets bucket. This setup drops both. It keeps only the inference
identity.

---

## Step 1 — Install OpenTofu ✅

Done on this machine (Debian 12, x86_64). The commands below use the official OpenTofu
apt repository. They ran as root.

```bash
apt-get update
apt-get install -y apt-transport-https ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://get.opentofu.org/opentofu.gpg -o /etc/apt/keyrings/opentofu.gpg
curl -fsSL https://packages.opentofu.org/opentofu/tofu/gpgkey | \
  gpg --no-tty --batch --dearmor -o /etc/apt/keyrings/opentofu-repo.gpg
chmod a+r /etc/apt/keyrings/opentofu.gpg /etc/apt/keyrings/opentofu-repo.gpg
printf 'deb [signed-by=/etc/apt/keyrings/opentofu.gpg,/etc/apt/keyrings/opentofu-repo.gpg] https://packages.opentofu.org/opentofu/tofu/any/ any main\ndeb-src [signed-by=/etc/apt/keyrings/opentofu.gpg,/etc/apt/keyrings/opentofu-repo.gpg] https://packages.opentofu.org/opentofu/tofu/any/ any main\n' \
  > /etc/apt/sources.list.d/opentofu.list
chmod a+r /etc/apt/sources.list.d/opentofu.list
apt-get update
apt-get install -y tofu
```

Verified result: `tofu version` reports **OpenTofu v1.13.11**.

`tofu init` and `tofu validate` also ran in `terraform/`. Both succeeded. The providers
resolved to the pinned versions: google **7.36.0**, local **2.9.0**. The lock file came
from the reference setup.

## Step 2 — Create the operator service account (Cloud Console) ⏳

You run this step in a browser. It needs your Google identity, not a key.

1. Open <https://console.cloud.google.com/>.
2. Select the target project in the project picker. Use the same project as the reference
   setup. Its ID goes into `terraform.tfvars` later, not into this guide.
3. Open **IAM & Admin → Service Accounts**.
4. Click **Create service account**.
5. Enter the name `herdr-v2-terraform`. The account ID fills in automatically.
6. Click **Create and continue**.
7. Grant these four roles, one at a time, in the "Grant this service account access to
   project" list:

   | Role name in the picker | Role ID | Why |
   |---|---|---|
   | Service Usage Admin | `roles/serviceusage.serviceUsageAdmin` | Enable the Vertex AI API |
   | Service Account Admin | `roles/iam.serviceAccountAdmin` | Create the inference account |
   | Service Account Key Admin | `roles/iam.serviceAccountKeyAdmin` | Create the inference account's key |
   | Project IAM Admin | `roles/resourcemanager.projectIamAdmin` | Bind `roles/aiplatform.user` to the new account |

   ⚠️ Service Account Admin does **not** include key creation. The official role
   reference lists `iam.serviceAccountKeys.*` only under Service Account Key Admin.
   Grant both.

8. Click **Continue**, then **Done**. Skip the optional user-access fields.
9. Open the new account in the list. Go to the **Keys** tab.
10. Click **Add key → Create new key**. Choose **JSON**. Click **Create**.
11. The browser downloads the key file. Its name looks like
    `<project-id>-<hex>.json`.

⚠️ An organization policy can block step 10. The constraint is
`iam.disableServiceAccountKeyCreation`. If the console refuses the key, check the
organization policies before you debug anything else.

⚠️ The downloaded file is a secret. Do not commit it. Do not paste it into chat.

## Step 3 — Place the operator key and write terraform.tfvars ✅

Run these commands on this machine. Replace `<downloaded-file>` with the real file name.

```bash
cd /root/herdr-workspaces/pi-coding-agent/setups/herdr-multiplexer-v2/terraform
mkdir -p key
mv ~/Downloads/<downloaded-file>.json key/          # adjust the source path to where you saved it
chmod 600 key/<downloaded-file>.json
cp terraform.tfvars.example terraform.tfvars
```

Then edit `terraform.tfvars`. Set both required values:

```hcl
gcp_project = "<project-id>"
gcp_svc_key = "./key/<downloaded-file>.json"
```

The region defaults to `us-central1`. The inference account defaults to
`herdr-gemini-inference`. `key/` and `*.tfvars` are gitignored.

## Step 4 — Plan, and read it ✅

```bash
cd /root/herdr-workspaces/pi-coding-agent/setups/herdr-multiplexer-v2/terraform
tofu init        # already done here; rerun after a fresh clone
tofu plan
```

Check the plan before you apply:

1. **Adds:** exactly five resources — the Vertex AI API enablement, the service account,
   the IAM binding, the key, and the local key file.
2. **No destroys, no replacements.** The existing accounts (`gemini-executor` and the
   reference project's live GM inference account) must not appear. They are not in this state.
3. The IAM binding grants only `roles/aiplatform.user`.

If the plan fails on permissions, recheck the four operator roles from step 2.

### Comparison with the reference project's existing operator

The reference project's existing operator account holds seven roles. This setup needs only
four. The mapping, checked against the official IAM role reference:

| Existing role | Needed here? | Note |
|---|---|---|
| Service Account Admin | Yes | Creates the inference account. Does not create keys. |
| Service Account Key Admin | Yes | Creates the key. The reference README's permission table missed this split. |
| Service Usage Admin | Yes | Enables the Vertex AI API. |
| Security Admin | Replaceable | Includes `resourcemanager.projects.getIamPolicy`/`setIamPolicy`, so it covered the IAM binding. Project IAM Admin is the narrower grant for the same need. |
| Service Account User | No | `actAs` attaches accounts to resources. This config attaches none. |
| AI Platform Admin | No | The operator manages no Vertex resources. The inference account calls the API. |
| Storage Admin | No | The assets bucket was dropped from this setup. |

## Step 5 — Apply ✅

Done 2026-12-09: `tofu apply v2.tfplan` → **5 added, 0 changed, 0 destroyed**. Outputs:

- `key_path` — `key/gemini-key.json` inside this directory (mode 0600; `key/` dir 0700).
- `inference_sa_email` — `herdr-gemini-inference@<project-id>.iam.gserviceaccount.com`.

The key id ends in `…710f`. Record rotation events here.

## Step 6 — Configure pi with the inference key ✅

pi 1.8.0 ships a built-in `google-vertex` provider. Its model list already contains
`gemini-4-neon` (verified in the installed `pi-ai` package data). No third-party
extension is needed.

Credentials can be configured **outside the pi interface**. pi reads `auth.json` in the
agent directory (`~/.pi/agent/auth.json`). A Vertex service-account credential is an
`api_key` entry with an `env` object (documented at
<https://docs.pi.dev/latest/providers>, "Google Vertex AI").

This setup merged the entry below into `auth.json`, keeping the existing provider
entries. Replace `<project-id>` with the real value. The file stays at mode 0600.

```json
{
  "google-vertex": {
    "type": "api_key",
    "env": {
      "GOOGLE_APPLICATION_CREDENTIALS": "/root/herdr-workspaces/pi-coding-agent/setups/herdr-multiplexer-v2/terraform/key/gemini-key.json",
      "GOOGLE_CLOUD_PROJECT": "<project-id>",
      "GOOGLE_CLOUD_LOCATION": "us"
    }
  }
}
```

⚠️ **Location findings (verified 2026-12-09).** `gemini-4-neon` serves only `global`,
`us`, and `eu` — `us-central1` returns 404. On this project (HK-billed), **all three
endpoints return intermittent 403** "Access requires an eligible paid billing account in
a supported region": first calls succeed, then most calls fail; spacing calls 75 s apart
does not help. This is a known upstream gating of Neon/Carbon for APAC-billed accounts
(see Sources). `gemini-4-argon` and `gemini-4-hydrogen` pass 6/6 on the same key.
**Chosen location: `us`** (multi-region; lower latency from HK than `eu`). The bundled
GenAI SDK routes `us`/`eu` to `aiplatform.<loc>.rep.googleapis.com` automatically.
The terraform `gcp_region` (`us-central1`) is only the provider region; it does not
constrain pi's location.

Alternative: the interactive `/login` → Google Vertex AI → "Service account credentials
file" flow writes the same entry. Plain environment variables
(`GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`) also
work; the stored `env` object takes priority over the process environment.

⚠️ Never point pi at the operator key. pi must use `gemini-key.json` only.

**Verify headlessly** (no interactive session needed):

```bash
pi -p --provider google-vertex --model gemini-4-neon "Reply with exactly: NEON-OK"
```

Verified result 2026-12-09: `NEON-OK`.

## Step 7 — Orchestrator model decision ✅ (Neon move deferred)

**Decision 2026-12-09 (owner): the orchestrator stays on `qwen4-max`.** Argon is too
expensive relative to qwen4-max for the value it adds. The Gemini connection stays
configured, so moving to Neon later is a two-line settings change.

Revisit when either happens:

- Google lifts the Neon billing gate (owner action below), or
- Qwen ships a better orchestrator model on the existing plan.

State of the config:

- `~/.pi-orchestrator/settings.json` → `qwen-token-plan-individual` / `qwen4-max`
  (reverted after a brief Neon switch; verified headless: `ORCH-QWEN-OK`).
- `~/.pi-worker/settings.json` → `qwen-token-plan-individual` / `deepseek-v4.1-flash-1214`
  (2026-12-15). The checkpoint postdates pi's cached catalogue, so a worker-scoped
  `~/.pi-worker/models.json` adds the model entry; see herdr-multiplexer guide §20 for the
  silent-fallback gotcha this fixed. Verified headless: worker session model =
  `deepseek-v4.1-flash-1214`.
- `google-vertex` credential stays in `~/.pi/agent/auth.json` (location `us`). Both
  role dirs symlink that file, so all roles can already reach Vertex. Caution: with Vertex
  authenticated, a `defaultModel` missing from the cached catalogue silently falls back to
  Vertex's built-in default (`gemini-4-argon`) — herdr-multiplexer guide §20.
- To move the orchestrator to Neon later, set these two keys in
  `~/.pi-orchestrator/settings.json`:

  ```json
  {
    "defaultProvider": "google-vertex",
    "defaultModel": "gemini-4-neon"
  }
  ```

**Blocker for Neon:** the billing-account-level restriction. Forum precedent: Google
lifted such a restriction after a report. Owner action: contact Google Cloud support or
the sales/account team with the project and billing account IDs, cite the error and the
forum threads in Sources, and ask for the Neon eligibility restriction to be lifted.

### Tracking the upstream Neon gate

Threads watched for a fix. Status checked 2026-12-14: **no fix announced**; latest
activity Nov 27–30, 2026. Each scheduled check also runs a brief web search for new
reports, workarounds, or fixes beyond these threads; promising new sources join the
table.

| Thread | What it establishes | Last activity seen |
|---|---|---|
| [APAC escalation (204677)](https://discuss.ai.google.dev/t/bug-escalation-paid-apac-region-based-gcp-accounts-hit-access-requires-an-eligible-paid-billing-account-in-a-supported-region-subject-to-our-terms-and-policies-error-id-56fd3cc7-39e1-4b03-af7f-43e4d75fff2a-16-both-agy-1-5-14-and-direct-vertex-ai/204677) | Google staff (Rebbanpalli_Naveen, Nov 27) confirm: backend billing/regional eligibility check, not a client issue. Forum support cannot lift it. Route: sales rep or a Cloud Support case with Project ID + Billing Account ID (never post these publicly). | Nov 27, 2026 (staff reply) |
| [Carbon intermittent 403 (205724)](https://discuss.ai.google.dev/t/gemini-4-carbon-on-vertex-ai-intermittent-403-access-requires-an-eligible-paid-billing-account-same-model-returns-200-and-403-within-minutes/205724) | Matches our 200/403 alternation exactly. Cites a **resolved Nov 16 case**: the account team confirmed a conservative default restriction on newest top-tier models at billing-account level, and lifted it. Also: a Basic (billing-only) support plan cannot open technical cases — use the sales rep or [Google Cloud Forum](https://discuss.google.dev/c/google-cloud/14) instead. | Nov 26, 2026 |
| [Neon in Antigravity, India (206379)](https://discuss.ai.google.dev/t/403-permission-denied-on-gemini-4-neon-in-antigravity-paid-gcp-account-india-pay-as-you-go/206379) | Staff reply (Nov 30): try US/Europe region; verify billing eligibility via Cloud Support. Same gate, different client. | Nov 30, 2026 (staff reply) |
| [India billing + Neon/Carbon (202991)](https://discuss.ai.google.dev/t/india-billing-developer-program-credits-on-gemini-api-prepay-gemini-4-neon-carbon-403-on-vertex/202991) | More affected APAC accounts; Neon/Carbon work on a paid AI Studio key while Vertex 403s. | Nov 20, 2026 |

Notes from the check:

- Staff suggested `gemini-4-hydrogen` as interim and said Argon "leaves November 30,
  2026" — that refers to the Antigravity lineup. Our Vertex `gemini-4-argon` test passed
  3/3 on Dec 9, so Argon still serves on Vertex.
- The restriction is invisible in AI Studio and the Cloud console.

**How to check back.** Open the threads and look for new staff replies or a lifted-
restriction report. Then retest — one success is not proof, the gate is intermittent:

```bash
for i in 1 2 3 4 5; do pi -p --provider google-vertex --model gemini-4-neon \
  "Reply with exactly: NEON-OK"; done
```

Require 5/5 before moving the orchestrator (step 7 switch snippet).

## Rotation and destroy warnings ⚠️

Read this before any destroy or key rotation.

- Destroying the key resource revokes the key server-side. Nothing un-revokes a key.
  `gcloud iam service-accounts undelete` can restore an account for 30 days. It cannot
  restore a key.
- The key resource sets `deletion_policy = "PREVENT"`. A destroy that would delete the
  key fails loudly. Removing that line is the deliberate act of rotation.
- Applying a rotated key replaces `key/gemini-key.json` in place. pi reads the new
  credential from the same path. The old credential stops working at that moment.
- The state file (`terraform.tfstate`) stays local and gitignored. It contains key
  material. Moving it to a remote backend is a separate, deliberate decision.

## Verification log

| Check | Status | Evidence |
|---|---|---|
| OpenTofu installed | ✅ 2026-12-08 | `tofu version` → OpenTofu v1.13.11, linux_amd64 |
| Providers pinned and downloaded | ✅ 2026-12-08 | `tofu init` → google 7.36.0, local 2.9.0 (signed) |
| Configuration valid | ✅ 2026-12-08 | `tofu validate` → "Success! The configuration is valid." |
| `gemini-4-neon` in pi's model list | ✅ 2026-12-08 | `pi-ai/dist/providers/data/google-vertex.json`, entry `chat:gemini-4-neon` |
| Service-account login flow exists | ✅ 2026-12-08 | `pi-ai/dist/providers/google-vertex.js` (source: `packages/ai/src/providers/google-vertex.ts`) |
| Operator role set checked | ✅ 2026-12-08 | Official IAM role reference: SA Admin lacks `iam.serviceAccountKeys.*`; Security Admin includes project `getIamPolicy`/`setIamPolicy` |
| Project ID scrubbed from tracked files | ✅ 2026-12-09 | Real ID lives only in gitignored `terraform.tfvars` and `key/`; tracked files use `<project-id>` |
| Operator SA created | ✅ 2026-12-09 | Owner created `herdr-v2-terraform` in the console; key placed in `terraform/key/` (0600) |
| `terraform.tfvars` written | ✅ 2026-12-09 | Real project ID + operator key path; file is 0600 and gitignored |
| `tofu plan` reviewed | ✅ 2026-12-09 | 5 to add, 0 to change, 0 to destroy; saved as `v2.tfplan` (gitignored). Key file hardened to 0600/0700 before saving |
| `tofu apply` | ✅ 2026-12-09 | `tofu apply v2.tfplan` → 5 added, 0 changed, 0 destroyed; key file 0600 |
| pi live inference with `gemini-4-neon` | ⚠️ intermittent | First calls returned `NEON-OK`; then sustained 403 on `global`, `us`, `eu`. Upstream billing gate, not config |
| Neon 403 investigation | ✅ 2026-12-09 | Bisected agent dirs (config-independent); 75 s spacing does not reset; known APAC-billing issue (Sources) |
| Upstream threads checked for updates | ✅ 2026-12-09 | No fix announced; staff confirmed backend eligibility gate; tracking table in step 7 |
| Fallback models on same key | ✅ 2026-12-09 | `gemini-4-argon` 3/3, `gemini-4-hydrogen` 3/3 (location `us`); 12–53 s per call |
| Orchestrator defaults | ✅ 2026-12-09 | Brief Neon switch, then reverted to qwen4-max per owner decision (`ORCH-QWEN-OK`); worker unchanged (`WORKER-QWEN-OK`); auth.json shared via symlink |
| Non-interactive auth config | ✅ 2026-12-09 | `google-vertex` entry merged into `~/.pi/agent/auth.json`; docs.pi.dev/latest/providers confirms the `env` format |
| Orchestrator on Neon, worker on Qwen | ⏸ deferred | Owner decision 2026-12-09: stay on qwen4-max; revisit after GCP lifts the gate or a better Qwen orchestrator model ships |

## Sources

- OpenTofu deb install: <https://opentofu.org/docs/intro/install/deb/>
- IAM role reference (role permission lists): <https://docs.cloud.google.com/iam/docs/roles-permissions/iam>
- pi provider auth (Vertex section): <https://docs.pi.dev/latest/providers>
- pi Vertex auth source: `packages/ai/src/providers/google-vertex.ts` in
  <https://github.com/earendil-works/pi>
- Reference setup and its operator-permission table:
  the project clone's `terraform/README.md`
- Neon locations (`global`, `us`, `eu` only):
  <https://docs.cloud.google.com/gemini/platform/models/gemini/4-neon>
- Known APAC-billing 403 threads (Nov 2026):
  <https://discuss.ai.google.dev/t/gemini-4-carbon-on-vertex-ai-intermittent-403-access-requires-an-eligible-paid-billing-account-same-model-returns-200-and-403-within-minutes/205724>
  <https://discuss.ai.google.dev/t/bug-escalation-paid-apac-region-based-gcp-accounts-hit-access-requires-an-eligible-paid-billing-account-in-a-supported-region-subject-to-our-terms-and-policies-error-id-56fd3cc7-39e1-4b03-af7f-43e4d75fff2a-16-both-agy-1-5-14-and-direct-vertex-ai/204677>
- v1 pending item: [`../herdr-multiplexer/CONFIGURATION_GUIDE.md`](../herdr-multiplexer/CONFIGURATION_GUIDE.md),
  "Remaining Step 9 items"

---

*Last updated: 2026-12-09 — setup complete: terraform identity + pi Vertex credential
verified; Neon intermittently 403-gated upstream (APAC billing); owner decision:
orchestrator stays qwen4-max, Neon move deferred (step 7).*

*Earlier (2026-12-08) — terraform config written, OpenTofu installed, init/validate pass.*
