#!/usr/bin/env bash
# site_tls (lib/tls.sh): proxied hosts get the Origin CA `tls` line, a block after a "DNS only" comment never does.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
A=$(mktemp -d); trap 'rm -rf "$A"' EXIT
# shellcheck source=../lib/tls.sh
. lib/tls.sh
reg_domains() { echo almash.ca; }
cert_ok() { [ "$1" = almash.ca ]; }
sed 's/__DOMAIN__/almash.ca/g' caddy/sites/hub.caddy.tmpl > "$A/hub.caddy"
site_tls "$A/hub.caddy"
fail=0
grep -A1 '^hub.almash.ca {' "$A/hub.caddy" | grep -q 'tls /etc/caddy/certs/almash.ca/cert.pem' || { echo "FAIL: hub.almash.ca has no Origin CA tls line"; fail=1; }
grep -A1 '^calls.almash.ca {' "$A/hub.caddy" | grep -q 'tls ' && { echo "FAIL: calls.almash.ca (DNS only) got the Origin CA certificate"; fail=1; }
cp "$A/hub.caddy" "$A/again"; site_tls "$A/again"; cmp -s "$A/hub.caddy" "$A/again" || { echo "FAIL: site_tls is not idempotent"; fail=1; }
[ "$fail" = 0 ] && echo "tls-site: ok"
exit "$fail"
