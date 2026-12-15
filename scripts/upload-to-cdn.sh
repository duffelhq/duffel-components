#!/usr/bin/env bash

# Exit if a command fails
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Define where to upload files too
GCP_PREFIX=gs://duffel-assets/components

# Gets current version from package.json 
VERSION=$(jq '.version' package.json -r)

# Check if version is empty
if [ -z "$VERSION" ]; then
  echo "Error: version is empty"
  exit 1
fi

# Human uploads need a time-limited PAM grant on duffel-assets (CI uses a service account).
if [ "${SKIP_DUFFEL_ASSETS_PAM:-}" != "1" ]; then
  bash "$SCRIPT_DIR/request-duffel-assets-pam-grant.sh" \
    --justification "Upload @duffel/components version ${VERSION} to CDN"
fi

# Check if folder exists
if gsutil -q stat "$GCP_PREFIX/$VERSION/duffel-ancillaries.js"; then
  if [ "${SKIP_DUFFEL_ASSETS_PAM:-}" = "1" ]; then
    echo "Error: Version \`$VERSION\` already exists on the CDN. Refusing to overwrite in CI." >&2
    exit 1
  fi

  # Confirm with user before overriding
  read -p "Version \`$VERSION\` already exists. Do you want to override it? (\`Y\` to continue) " -n 1 -r
  echo
  if [[ $REPLY =~ ^[Yy]$ ]]; then
    # Delete old version from GCP
    gcloud storage rm -r "$GCP_PREFIX/$VERSION"
  else
    echo "Aborting script."
    exit 1
  fi
fi
 
# Uploads fixtures
gcloud storage cp -r cdn-dist "$GCP_PREFIX/$VERSION"
 