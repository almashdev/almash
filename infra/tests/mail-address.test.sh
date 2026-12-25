#!/usr/bin/env bash
# Test of the mailing address job (lib/jobs.sh, REQ-130) with a pretend container: a sealed value opens on the server and
# reaches each brand's own setting, never the output, and every brand the job knows is in jobs.conf.
#   infra/tests/mail-address.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
export STATE="$W/state"; mkdir -p "$STATE" "$W/src"; cp "$ROOT/jobs/_shared/mail-address.mjs" "$W/src/"
# shellcheck source=../lib/jobs.sh
. "$ROOT/lib/jobs.sh"
reg_check() { :; }
die() { echo "die: $*"; exit 1; }
job_run() { :; }
alert() { :; }
job_run_node() { grep -oE 'mail-address\.mjs [a-z_.]+' <<<"$3"; cmp -s "$2/value" "$W/plain" && echo opened; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
printf '1 Test Street, Unit T, Testville' > "$W/plain"
( cmd_job tokenrocket seal-key "$W/src" "" ) | sed -n '/BEGIN/,/END/p' > "$W/pub"
sealed=$(openssl pkeyutl -encrypt -pubin -inkey "$W/pub" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$W/plain" | base64 -w0)
while read -r slug key; do
  out=$( ( cmd_job "$slug" mail-address "$W/src" "$sealed" ) 2>&1 )
  is "$slug: the value opens and goes to $key" "$(grep -E '^(mail-address|opened)' <<<"$out" | tr '\n' ' ')" "mail-address.mjs $key opened "
  is "$slug: the output never shows it" "$(grep -c 'Test Street' <<<"$out" || true)" 0
  is "$slug: both jobs are listed" "$(grep -cE "^$slug +(seal-key|mail-address) " "$ROOT/server/jobs.conf")" 2
done <<'L'
adrunners brand.mailing_address
ajar invite_mail_address
almash mailing_address
boook supply_mail_address
buyback brand.mailing_address
cleanguys brand.mailing_address
tokenrocket brand.mailing_address
zillions brand.mailing_address
L
