# Provider version constraints.
#
# The sanctioned tool for this directory is OpenTofu. Pins match the reference setup at
# /root/herdr-workspaces/deepGM-TRPG/terraform/ (google 7.36.0, local 2.9.0).

terraform {
  required_version = ">= 1.6.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.36"
    }

    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }
}
