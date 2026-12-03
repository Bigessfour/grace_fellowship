#!/bin/bash
# Creates the Grace Fellowship bucket, site, login, and upload API.
# Refuses any account other than Steve's personal account.
# Does not turn on S3 server access logs. Ask before adding a log bucket.
set -euo pipefail
cd "$(dirname "$0")"
PROFILE="${AWS_PROFILE:-steve}"
REGION="${AWS_REGION:-us-east-2}"
EXPECTED="570912405222"
STACK="grace-fellowship"

ACCOUNT="$(aws sts get-caller-identity --profile "$PROFILE" --query Account --output text)"
if [[ "$ACCOUNT" != "$EXPECTED" ]]; then
  echo "Refusing to deploy. Profile ${PROFILE} is account ${ACCOUNT}. Expected ${EXPECTED}."
  exit 1
fi

aws cloudformation deploy \
  --profile "$PROFILE" \
  --region "$REGION" \
  --stack-name "$STACK" \
  --template-file template.yaml \
  --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset

pushd lambda >/dev/null
npm ci --omit=dev
zip -qr ../upload.zip index.js node_modules package.json
popd >/dev/null

aws lambda update-function-code \
  --profile "$PROFILE" \
  --region "$REGION" \
  --function-name "${STACK}-upload" \
  --zip-file fileb://upload.zip >/dev/null
aws lambda wait function-updated \
  --profile "$PROFILE" \
  --region "$REGION" \
  --function-name "${STACK}-upload"

SITE="$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='SiteUrl'].OutputValue" --output text)"
API="$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='ApiBase'].OutputValue" --output text)"
POOL="$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" --output text)"
CLIENT="$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='ClientId'].OutputValue" --output text)"
BUCKET="$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)"
HOST="${SITE#https://}"

python3 - "$REGION" "$POOL" "$CLIENT" "$API" <<'PY' > config.deploy.js
import sys
region, pool, client, api = sys.argv[1:]
print("window.GF_CONFIG = {")
print(f'  region: "{region}",')
print(f'  userPoolId: "{pool}",')
print(f'  clientId: "{client}",')
print(f'  apiBase: "{api}"')
print("};")
PY

aws s3 sync .. "s3://${BUCKET}" \
  --profile "$PROFILE" \
  --region "$REGION" \
  --exclude ".git/*" \
  --exclude ".cursor/*" \
  --exclude "infra/*" \
  --exclude "sermons.json" \
  --exclude "config.js" \
  --exclude "config.deploy.js" \
  --exclude "WEBSITE-BRIEF.md" \
  --exclude ".gitignore" \
  --exclude ".DS_Store" \
  --exclude "*/node_modules/*"

aws s3 cp config.deploy.js "s3://${BUCKET}/config.js" \
  --profile "$PROFILE" --region "$REGION" \
  --content-type "text/javascript" \
  --cache-control "public, max-age=60"

if aws s3api head-object --profile "$PROFILE" --region "$REGION" --bucket "$BUCKET" --key sermons.json >/dev/null 2>&1; then
  echo "Leaving the live sermon catalog in place."
else
  aws s3 cp ../sermons.json "s3://${BUCKET}/sermons.json" \
    --profile "$PROFILE" --region "$REGION" \
    --content-type "application/json" \
    --cache-control "public, max-age=30"
fi

aws s3api put-bucket-cors --profile "$PROFILE" --region "$REGION" --bucket "$BUCKET" --cors-configuration "{
  \"CORSRules\": [{
    \"AllowedOrigins\": [\"http://127.0.0.1:8765\", \"http://localhost:8765\", \"https://gfonline.us\", \"https://www.gfonline.us\", \"https://${HOST}\"],
    \"AllowedMethods\": [\"PUT\", \"GET\", \"HEAD\"],
    \"AllowedHeaders\": [\"*\"],
    \"ExposeHeaders\": [\"ETag\"],
    \"MaxAgeSeconds\": 3000
  }]
}"

echo "Site: ${SITE}"
echo "Create Shannon's login, which emails him a temporary password:"
echo "aws cognito-idp admin-create-user --profile ${PROFILE} --region ${REGION} --user-pool-id ${POOL} --username shannon --user-attributes Name=email,Value=shannondobryan@yahoo.com Name=email_verified,Value=true"
echo "aws cognito-idp admin-add-user-to-group --profile ${PROFILE} --region ${REGION} --user-pool-id ${POOL} --username shannon --group-name pastors"
