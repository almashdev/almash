#!/usr/bin/env bash
# The mail records of one brand after a deploy (REQ-112): mail-auth.sh <slug>, from the root of this repository. The domain
# comes from infra/businesses.conf, its DKIM names from infra/server/ses-dns.conf. Always exits 0: a missing record is a
# warning on the run page, because the release itself is good. Called by .github/workflows/deploy-brand.yml.
set -euo pipefail
slug="${1:?slug}"
domain=$(awk -v s="$slug" '$1 == s { print $8 }' infra/businesses.conf)
[ -n "$domain" ] || { echo "::warning title=Mail records not checked::no domain for '$slug' in infra/businesses.conf"; exit 0; }
read -ra dkim <<< "$(awk -v d="$domain" '$1 == d { print $2, $3, $4 }' infra/server/ses-dns.conf)"
[ "${#dkim[@]}" -eq 3 ] || { echo "::warning title=Mail records not checked::$domain has no line in infra/server/ses-dns.conf"; exit 0; }
for try in 1 2 3; do # a DNS answer can be lost: only what is missing three times counts
  if out=$(node "${MAIL_AUTH_BIN:-packages/kit/bin/check-mail-auth.mjs}" "$domain" --mail-from "mail.$domain" "${dkim[@]}" 2>&1); then echo "$out"; exit 0; fi
  [ "$try" = 3 ] || sleep "${MAIL_AUTH_WAIT:-10}"
done
echo "$out"
echo "::warning title=Mail records missing for $domain::${out//$'\n'/; }. Mail from this brand can land in spam. Run the ses-dns workflow in almashdev/almash."
{ echo "## Mail records missing for $domain"; echo; echo '```'; echo "$out"; echo '```'; echo "Mail from this brand can land in spam. Run the ses-dns workflow in almashdev/almash. The release itself is live."; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
