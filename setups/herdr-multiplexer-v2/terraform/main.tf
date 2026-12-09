# herdr-multiplexer v2 — Gemini inference identity
#
# Adapted from the reference project's terraform/main.tf with the storage
# half removed. This configuration declares ONE thing: the service account pi calls
# Gemini through, plus its key file.
#
# Two identities, deliberately different:
#   - OPERATOR: the account whose key `gcp_svc_key` points at. Created by hand in the
#     Cloud Console. Runs OpenTofu. Not declared here.
#   - INFERENCE: `herdr-gemini-inference`, created below. Holds roles/aiplatform.user
#     and nothing else. Cannot run tooling.
#
# Nothing here is executed by an agent. A human follows ../CONFIGURATION_GUIDE.md.

# 1. Enable the Vertex AI API.
resource "google_project_service" "vertex_api" {
  project            = var.gcp_project
  service            = "aiplatform.googleapis.com"
  disable_on_destroy = false
}

# 2. The service account that calls Gemini.
#
#    New account id on purpose: the project already holds `gemini-executor` (dead key)
#    and the reference project's live GM inference account (used by its notebooks). A distinct id means
#    this setup can come up and be verified without touching either.
resource "google_service_account" "inference_sa" {
  account_id   = var.inference_sa_account_id
  display_name = "herdr-multiplexer v2 inference (Gemini / Vertex AI)"
  project      = var.gcp_project
}

# 3. Least-privilege role: call Vertex AI models, nothing more.
resource "google_project_iam_member" "inference_sa_user_binding" {
  project = var.gcp_project
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.inference_sa.email}"

  depends_on = [google_project_service.vertex_api]
}

# 4. The private key.
#
#    WARNING — destroying this resource revokes the key server-side, and nothing
#    un-revokes it. `deletion_policy = "PREVENT"` makes any apply or destroy that would
#    delete the key fail loudly. Removing that line is the deliberate, documented act
#    of rotating the credential.
resource "google_service_account_key" "inference_sa_key" {
  service_account_id = google_service_account.inference_sa.name
  public_key_type    = "TYPE_X509_PEM_FILE"
  private_key_type   = "TYPE_GOOGLE_CREDENTIALS_FILE"
  deletion_policy    = "PREVENT"
}

# 5. Write the key where pi expects it.
#
#    pi's google-vertex login stores this path as GOOGLE_APPLICATION_CREDENTIALS.
#    The path must stay stable: rotating the key replaces the file contents, and pi
#    picks up the new credential without reconfiguration.
resource "local_file" "inference_key_file" {
  content              = base64decode(google_service_account_key.inference_sa_key.private_key)
  filename             = "${path.module}/key/gemini-key.json"
  file_permission      = "0600"
  directory_permission = "0700"
}

# ---------------------------------------------------------------------------
# Outputs
# ---------------------------------------------------------------------------

output "key_path" {
  value       = local_file.inference_key_file.filename
  description = "Path to the JSON private key written for the inference service account."
}

output "inference_sa_email" {
  value       = google_service_account.inference_sa.email
  description = "Email of the service account that calls Gemini. Distinct from the operator identity."
}
