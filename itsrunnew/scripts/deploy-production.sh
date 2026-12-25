#!/usr/bin/env bash
set -euo pipefail

readonly EXPECTED_ACCOUNT='470447451992'
readonly EXPECTED_REGION='ap-northeast-1'

: "${AWS_REGION:?AWS_REGION is required}"
: "${PRODUCTION_BUCKET:?PRODUCTION_BUCKET is required}"
: "${PRODUCTION_DISTRIBUTION_ID:?PRODUCTION_DISTRIBUTION_ID is required}"
: "${PRODUCTION_DOMAIN:?PRODUCTION_DOMAIN is required}"
: "${PRODUCTION_URL:?PRODUCTION_URL is required}"

case "${ITSRUN_DEPLOY_SCOPE:-}" in
  app|data) ;;
  *) echo 'Production scope must be app or data.' >&2; exit 1;;
esac

[[ "$AWS_REGION" == "$EXPECTED_REGION" ]] || { echo 'Unexpected AWS region.' >&2; exit 1; }
[[ "$PRODUCTION_URL" == "https://$PRODUCTION_DOMAIN" ]] || { echo 'Production URL and domain do not match.' >&2; exit 1; }
if [[ "${ITSRUN_DEPLOY_SCOPE:-all}" == 'data' ]]; then
  [[ -f dist/availability/manifest.json ]] || { echo 'dist/ availability is missing.' >&2; exit 1; }
else
  [[ -f dist/index.html && -d dist/assets ]] || { echo 'dist/ is missing or incomplete.' >&2; exit 1; }
fi

caller_account="$(aws sts get-caller-identity --query Account --output text)"
[[ "$caller_account" == "$EXPECTED_ACCOUNT" ]] || { echo 'Unexpected AWS account.' >&2; exit 1; }

# Read each target once so all checks use the same metadata snapshot.
bucket_tags="$(aws s3api get-bucket-tagging --bucket "$PRODUCTION_BUCKET" --query "[TagSet[?Key=='Project'].Value | [0], TagSet[?Key=='Environment'].Value | [0]]" --output text)"
IFS=$'\t' read -r bucket_project bucket_environment <<< "$bucket_tags"
[[ "$bucket_project" == 'ItsRun' && "$bucket_environment" == 'Production' ]] || { echo 'Production bucket tags do not match.' >&2; exit 1; }

distribution="$(aws cloudfront get-distribution --id "$PRODUCTION_DISTRIBUTION_ID" --query "Distribution.[DomainName,Status,DistributionConfig.Origins.Items[0].DomainName,contains(DistributionConfig.Aliases.Items || \`[]\`, 'itsrun.info')]" --output text)"
IFS=$'\t' read -r distribution_domain distribution_status distribution_origin production_alias <<< "$distribution"
[[ "$distribution_status" == 'Deployed' ]] || { echo 'Production distribution is not deployed.' >&2; exit 1; }
[[ "$distribution_origin" == "$PRODUCTION_BUCKET.s3.$AWS_REGION.amazonaws.com" ]] || { echo 'Production distribution origin does not match.' >&2; exit 1; }
if [[ "$PRODUCTION_DOMAIN" == 'itsrun.info' ]]; then
  [[ "$production_alias" == True ]] || { echo 'Production alias is not attached.' >&2; exit 1; }
else
  [[ "$PRODUCTION_DOMAIN" == "$distribution_domain" ]] || { echo 'Production verification domain does not match.' >&2; exit 1; }
fi

node scripts/deploy-content.mjs "$PRODUCTION_BUCKET" "$PRODUCTION_DISTRIBUTION_ID"

printf 'Production content deployment finished.\n'
