#!/usr/bin/env bash
# The live check of a release from outside the server (called by .github/workflows/deploy-brand.yml).
#
#   live-check.sh named     asked before the release: prints nothing when the server has no certificate for the name, else 1
#   live-check.sh release   the server, asked by name, must serve GITHUB_SHA with a matching schema
#
# release ends with 0 (live) or 1 (roll back). A brand whose domain is not ours yet has no certificate on the server, so
# the name cannot be asked at all (curl 35: no TLS). The server's own check inside (almash deploy: version, schema, pages)
# passed by then, so that is a warning and the release stays. A name the server knew before the release never gets
# this exception, and neither does one it could not be asked about.
#
# Environment: PUBLIC_HOST, DEPLOY_HOST, GITHUB_SHA, NAMED (what `named` printed), TRIES and PAUSE for the test.
set -uo pipefail
ask() { curl -sk --max-time 15 --resolve "$PUBLIC_HOST:443:$DEPLOY_HOST" "https://$PUBLIC_HOST/api/health"; }
case "${1:-}" in
  named)
    for _ in 1 2 3; do
      rc=0; ask > /dev/null || rc=$?
      [ "$rc" = 35 ] || { echo 1; exit 0; }
      sleep "${PAUSE:-5}"
    done
    exit 0 ;;
  release) ;;
  *) echo "usage: live-check.sh named|release" >&2; exit 2 ;;
esac
no_tls=1
for _ in $(seq 1 "${TRIES:-12}"); do
  rc=0; h=$(ask) || rc=$?
  [ "$rc" = 35 ] || no_tls=""
  # shellcheck disable=SC2016
  if [ -n "$h" ] && jq -e --arg v "$GITHUB_SHA" '.ok == true and ((.version // "") as $x | ($v | startswith($x)) and ($x | length) >= 7)
       and ((.schema | tostring | tonumber? // -1) == (.db_schema | tostring | tonumber? // -2))' <<<"$h" > /dev/null 2>&1; then
    echo "::notice::live on the server: $(jq -c '{version, schema, db_schema}' <<<"$h")"
    exit 0
  fi
  sleep "${PAUSE:-5}"
done
if [ -n "$no_tls" ] && [ -z "${NAMED:-}" ]; then
  echo "::warning::the server has no certificate for https://$PUBLIC_HOST, so the domain is not set up yet. The release is on the server and passed its check there; nobody can open it until the domain is ours and server-provision made its certificate."
  exit 0
fi
echo "::error::https://$PUBLIC_HOST/api/health on the server: ${h:0:300}"
exit 1
