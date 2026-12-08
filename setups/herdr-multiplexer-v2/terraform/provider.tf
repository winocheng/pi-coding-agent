# GCP provider.
#
# Authentication: a service-account key file whose path is supplied through `gcp_svc_key`.
# The account behind that key is the OPERATOR identity — the one that runs OpenTofu.
# It is NOT the `herdr-gemini-inference` account this configuration creates.
#
# The operator key is created by hand in the Cloud Console (see ../CONFIGURATION_GUIDE.md,
# step 2) and dropped into ./key/. The key/ directory is gitignored.

provider "google" {
  credentials = file(var.gcp_svc_key)
  project     = var.gcp_project
  region      = var.gcp_region
}
