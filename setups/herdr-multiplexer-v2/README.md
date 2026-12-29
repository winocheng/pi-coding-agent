# herdr-multiplexer v2 — Gemini 4 Neon credentials

**Status: setup complete; Neon orchestrator move closed (2026-12-24).** OpenTofu created the
inference identity and pi authenticates with it (verified 2026-12-09). `gemini-4-neon`
replies only intermittently — a known billing-account gate for APAC accounts (guide
steps 6–7). Owner decision: the orchestrator stays on `qwen4-max`; the Gemini connection
stays configured for a later switch. This record continues the
[herdr-multiplexer (v1)](../herdr-multiplexer/README.md) setup in a separate folder.

## Scope

v1 left one model item open: *"Gemini 4 Neon model for the orchestrator: pending
credentials."* This setup closes that item. It gives pi a least-privilege Google Cloud
identity that can call Gemini on Vertex AI, and nothing else.

The setup reuses the pattern of the reference project's `terraform/`. It drops
the parts this machine does not need: the Cloud Storage API and the assets bucket.

## Environment

| Item | Value |
|---|---|
| Machine | Debian GNU/Linux 12 (bookworm), x86_64 |
| OpenTofu | v1.13.11 (apt, official OpenTofu repository) |
| pi | 1.8.0, built-in `google-vertex` provider includes `gemini-4-neon` |
| GCP project | Reused from the reference setup. The real ID lives only in gitignored `terraform/terraform.tfvars` |
| Region | terraform provider: `us-central1`. pi location: **`us`** multi-region (Neon serves only `global`/`us`/`eu`; all intermittently 403 on this HK-billed project — see guide) |

## Layout

```text
setups/herdr-multiplexer-v2/
├── README.md                           # this file
├── CONFIGURATION_GUIDE.md              # step-by-step procedure and verification log
├── RESEARCH-until-interval-anomaly.md  # tool-parameter failure study + cadence workaround
├── DESIGN-collie-pi-ui-bridge.md       # proposed ColliePWA <-> Pi structured UI side-channel
├── TRIAL-pi-modulator-worker.md        # controlled trial & config runbook for pi-modulator on ~/.pi-worker
└── terraform/
    ├── main.tf             # Vertex API, inference SA, IAM binding, key, key file
    ├── provider.tf         # google provider, operator-key auth
    ├── variables.tf
    ├── versions.tf         # google ~> 7.36, local ~> 2.9
    ├── terraform.tfvars.example
    ├── .terraform.lock.hcl # copied from the reference setup (7.36.0 / 2.9.0)
    ├── .gitignore          # excludes key/, *.tfvars, *.tfstate
    └── key/                # gitignored; operator + inference keys land here
```

## Two identities

| Identity | Created by | Purpose |
|---|---|---|
| `herdr-v2-terraform` (operator) | You, in the Cloud Console | Runs OpenTofu. Enables APIs, creates accounts and keys, edits project IAM. |
| `herdr-gemini-inference` | OpenTofu | Calls Gemini. Holds `roles/aiplatform.user` only. pi uses its key. |

The operator key never reaches pi. The inference key never runs tooling.

## Next step

The Neon wait is closed (owner decision, 2026-12-24): the final check still hit the
intermittent 403 gate, so the restriction is treated as permanent for this account.
The orchestrator stays on qwen4-max. The evaluated way forward is the **Antigravity
route** — a paid Google AI Pro subscription reaches Neon inside subscription quota,
outside the GCP billing gate. pi connects through the owner-chosen
`@estebanforge/pi-antigravity-bridge` extension (decision 2026-12-29; setup steps and
caveats in the guide, "Antigravity route evaluation"). Nothing is installed yet. To
unblock direct Vertex Neon instead, contact Google Cloud support with the project
and billing account IDs and ask about "verified enterprise customer" eligibility.
