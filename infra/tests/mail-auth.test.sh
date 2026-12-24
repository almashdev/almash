#!/usr/bin/env bash
# infra/ci/mail-auth.sh (REQ-112): the right domain, MAIL FROM host and DKIM names are asked, and a missing record warns without failing.
set -euo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail() { echo "FAIL $*"; exit 1; }
export MAIL_AUTH_WAIT=0 GITHUB_STEP_SUMMARY="$T/sum"
echo 'console.log("ASKED " + process.argv.slice(2).join(" "));' > "$T/ok.mjs"
printf '%s\n' 'console.error("FAIL no SPF record on mail.x\nFAIL no DMARC"); process.exit(1);' > "$T/bad.mjs"
n=0
for slug in $(awk '!/^#/ && NF { print $1 }' infra/businesses.conf); do
  out=$(MAIL_AUTH_BIN="$T/ok.mjs" bash infra/ci/mail-auth.sh "$slug")
  [[ "$out" =~ ^ASKED\ ([a-z.]+)\ --mail-from\ mail\.([a-z.]+)(\ [a-z0-9]{32}){3}$ && "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ]] || fail "$slug: $out"
  n=$((n + 1))
done
[ "$n" -ge 8 ] || fail "only $n apps"
out=$(MAIL_AUTH_BIN="$T/bad.mjs" bash infra/ci/mail-auth.sh ajar) || fail "a missing record failed the job"
grep -q '^::warning title=Mail records missing for ajar.rent::FAIL no SPF record on mail.x; FAIL no DMARC' <<< "$out" || fail "$out"
grep -q 'no DMARC' "$T/sum" || fail "no summary"
out=$(bash infra/ci/mail-auth.sh nosuch) && grep -q 'not checked' <<< "$out" || fail "an unknown slug"
echo "mail-auth: ok ($n apps)"
