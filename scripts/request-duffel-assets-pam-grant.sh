#!/usr/bin/env bash

# Requests a 1-hour PAM grant to upload to the duffel-assets bucket
# (entitlement: object-user-duffel-assets in duffel-prod-fda1bc52).
#
# Usage:
#   request-duffel-assets-pam-grant.sh [--justification TEXT] [--skip-if-access]
#
# Exit codes:
#   0 - Access is available (existing grant or check skipped)
#   1 - Failure

set -euo pipefail

readonly GCP_PROJECT="duffel-prod-fda1bc52"
readonly ENTITLEMENT_ID="object-user-duffel-assets"
readonly ENTITLEMENT="projects/${GCP_PROJECT}/locations/global/entitlements/${ENTITLEMENT_ID}"
readonly REQUESTED_DURATION="3600s"
readonly POLL_SECONDS=10
readonly APPROVAL_TIMEOUT_SECONDS=900
readonly GCLOUD_FAILURES_ALLOWED=3

JUSTIFICATION="Upload to duffel-assets CDN"
SKIP_IF_ACCESS=true

usage() {
  echo "Request temporary write access to the duffel-assets bucket via Google Cloud PAM."
  echo ""
  echo "Usage:"
  echo "  request-duffel-assets-pam-grant.sh [--justification TEXT] [--always-request]"
  echo ""
  echo "Options:"
  echo "  --justification TEXT   Shown to approvers (default: \"Upload to duffel-assets CDN\")"
  echo "  --always-request       Request a grant even when list access already works"
  echo "  --help                 Show this help message"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --justification)
      shift
      JUSTIFICATION="${1:?--justification requires a value}"
      ;;
    --always-request)
      SKIP_IF_ACCESS=false
      ;;
    --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

if ! command -v gcloud >/dev/null 2>&1; then
  echo "Error: gcloud is not installed. See CONTRIBUTING.md for setup." >&2
  exit 1
fi

gcloud_quiet() {
  CLOUDSDK_CORE_LOG_HTTP=false CLOUDSDK_CORE_DISABLE_FILE_LOGGING=true gcloud "$@"
}

account=$(gcloud_quiet config get-value account 2>/dev/null | tr '[:upper:]' '[:lower:]') || account=""
if [[ "$account" != *@duffel.com ]]; then
  echo "Error: Sign in with your Duffel Google account first: gcloud auth login" >&2
  exit 1
fi

work_dir=$(mktemp -d)
trap 'rm -rf "$work_dir"' EXIT

has_duffel_assets_access() {
  gcloud_quiet storage ls "gs://duffel-assets/" --limit=1 >/dev/null 2>"$work_dir/access.err"
}

grant_state() {
  gcloud_quiet pam grants describe "$1" --format='value(state)' 2>>"$work_dir/gcloud.err"
}

say_gcloud_error() {
  local line
  line=$(grep -m 1 'ERROR' "$work_dir/gcloud.err" 2>/dev/null) || line=""
  if [ -n "$line" ]; then
    echo "$line" >&2
  fi
}

fail_if_grant_ended() {
  case "$1" in
    DENIED)
      echo "Error: Your PAM request was declined. Check with an approver before trying again." >&2
      exit 1
      ;;
    EXPIRED)
      echo "Error: Your PAM request expired without approval. Run the upload script again." >&2
      exit 1
      ;;
    ACTIVATION_FAILED)
      echo "Error: Google Cloud could not activate the grant. Ask Foundations for help." >&2
      exit 1
      ;;
    REVOKING | REVOKED | ENDED | WITHDRAWING | WITHDRAWN)
      echo "Error: Your PAM grant ended before upload could proceed. Request access again." >&2
      exit 1
      ;;
  esac
}

# Returns grant name on stdout. Reuses an open grant when one already exists.
request_grant() {
  local open_grant="" name state

  while IFS=$'\t' read -r name state; do
    case "$state" in
      ACTIVE)
        printf '%s' "$name"
        return 0
        ;;
      APPROVAL_AWAITED | SCHEDULED | ACTIVATING)
        [ -n "$open_grant" ] || open_grant="$name"
        ;;
    esac
  done < <(
    gcloud_quiet pam grants search \
      --entitlement="$ENTITLEMENT" \
      --caller-relationship=had-created \
      --format='value(name,state)' 2>>"$work_dir/gcloud.err" || true
  )

  if [ -n "$open_grant" ]; then
    printf '%s' "$open_grant"
    return 0
  fi

  gcloud_quiet pam grants create \
    --entitlement="$ENTITLEMENT" \
    --requested-duration="$REQUESTED_DURATION" \
    --justification="$JUSTIFICATION" \
    --format='value(name)' 2>>"$work_dir/gcloud.err"
}

wait_for_grant() {
  local grant="$1" deadline state failures=0
  deadline=$((SECONDS + APPROVAL_TIMEOUT_SECONDS))

  while :; do
    state=$(grant_state "$grant") || state=""
    if [ -z "$state" ]; then
      failures=$((failures + 1))
      if [ "$failures" -ge "$GCLOUD_FAILURES_ALLOWED" ]; then
        say_gcloud_error
        echo "Error: Could not check PAM grant status. Ensure you are signed in with gcloud auth login." >&2
        exit 1
      fi
    else
      failures=0
    fi

    [ "$state" = ACTIVE ] && return 0
    fail_if_grant_ended "$state"

    [ "$SECONDS" -lt "$deadline" ] || {
      echo "Error: PAM approval was not granted within 15 minutes." >&2
      exit 1
    }
    sleep "$POLL_SECONDS"
  done
}

if [ "$SKIP_IF_ACCESS" = true ] && has_duffel_assets_access; then
  echo "Already have access to gs://duffel-assets (active PAM grant or service account)."
  exit 0
fi

echo "Requesting 1-hour PAM grant (${ENTITLEMENT_ID}) for ${account}..."
echo "An engineering lead or Foundations team member may need to approve the request."

grant=$(request_grant) || grant=""
if [ -z "$grant" ]; then
  say_gcloud_error
  echo "Error: Could not request PAM access. You may not be eligible for ${ENTITLEMENT_ID}." >&2
  exit 1
fi

state=$(grant_state "$grant") || state=""
if [ "$state" = ACTIVE ]; then
  echo "PAM grant is already active."
  exit 0
fi

if [ "$state" = APPROVAL_AWAITED ]; then
  echo "Waiting for PAM approval (grant: ${grant##*/})..."
else
  echo "Waiting for PAM grant to become active (state: ${state:-unknown})..."
fi

wait_for_grant "$grant"

if ! has_duffel_assets_access; then
  if [ -s "$work_dir/access.err" ]; then
    head -n 1 "$work_dir/access.err" >&2
  fi
  echo "Error: PAM grant is active but gs://duffel-assets is still not accessible. Wait a moment and retry." >&2
  exit 1
fi

echo "PAM grant active. You can upload to gs://duffel-assets for up to 1 hour."