#!/usr/bin/env bash
set -euo pipefail

readonly INVALIDATION_PATHS="/*"
readonly HTML_CACHE_CONTROL="public, max-age=0, must-revalidate"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly ROOT

: "${VITE_API_URL:?set VITE_API_URL to the public API origin the browser calls}"
: "${APP_BUCKET:?set APP_BUCKET to the AppBucket stack output}"
: "${APP_DISTRIBUTION_ID:?set APP_DISTRIBUTION_ID to the AppDistributionId stack output}"
: "${ADMIN_BUCKET:?set ADMIN_BUCKET to the AdminBucket stack output}"
: "${ADMIN_DISTRIBUTION_ID:?set ADMIN_DISTRIBUTION_ID to the AdminDistributionId stack output}"
: "${LANDING_BUCKET:?set LANDING_BUCKET to the LandingBucket stack output}"
: "${LANDING_DISTRIBUTION_ID:?set LANDING_DISTRIBUTION_ID to the LandingDistributionId stack output}"

export AWS_PAGER=""
export VITE_API_URL

publish() {
  local directory="$1"
  local bucket="$2"
  local distribution_id="$3"
  [[ -f "$directory/index.html" ]] || {
    echo "deploy-frontend: $directory has no index.html, the build did not produce it" >&2
    exit 1
  }
  aws s3 sync "$directory" "s3://$bucket" --delete --exclude "*.html"
  aws s3 sync "$directory" "s3://$bucket" --delete --exclude "*" --include "*.html" --cache-control "$HTML_CACHE_CONTROL"
  aws cloudfront create-invalidation --distribution-id "$distribution_id" --paths "$INVALIDATION_PATHS" >/dev/null
  echo "deploy-frontend: published $directory to s3://$bucket"
}

(cd "$ROOT/client" && yarn build:app && yarn build:admin)
(cd "$ROOT/landing" && npm run build)

publish "$ROOT/client/dist" "$APP_BUCKET" "$APP_DISTRIBUTION_ID"
publish "$ROOT/client/dist-admin" "$ADMIN_BUCKET" "$ADMIN_DISTRIBUTION_ID"
publish "$ROOT/landing/out" "$LANDING_BUCKET" "$LANDING_DISTRIBUTION_ID"
