variable "gcp_project" {
  description = "GCP project ID. Set it in terraform.tfvars (gitignored). Do not hardcode it in tracked files."
  type        = string
}

variable "gcp_region" {
  description = "GCP region for the provider. Independent of pi's GOOGLE_CLOUD_LOCATION ('us' multi-region; gemini-4-neon serves only global/us/eu)."
  type        = string
  default     = "us-central1"
}

variable "gcp_svc_key" {
  description = "Path to the OPERATOR service-account key JSON used to run OpenTofu. Not the inference account this configuration creates."
  type        = string
  sensitive   = true
}

variable "inference_sa_account_id" {
  description = "Account id for the service account that calls Gemini. Deliberately distinct from the reference project's existing accounts (gemini-executor and the live GM inference account) so nothing existing is touched."
  type        = string
  default     = "herdr-gemini-inference"
}
