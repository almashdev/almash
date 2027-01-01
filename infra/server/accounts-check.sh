#!/usr/bin/env bash
# The state of every brand domain and whose accounts our Cloudflare keys open (.github/workflows/accounts-check.yml).
# Read only. The log is public: yes, no and public DNS facts, never an id, a key, an address or an account name.
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
CF=https://api.cloudflare.com/client/v4
dns() { curl -sS -m 15 "https://dns.google/resolve?name=$1&type=$2" | jq -r '[.Answer[]?.data] | sort | join(" ")' 2>/dev/null; }
registered() { # registered <domain>: yes, no or unknown, from the registry's public record
  local code; code=$(curl -sS -L -m 20 -o /dev/null -w '%{http_code}' "https://rdap.org/domain/$1" 2>/dev/null)
  case "$code" in 200) echo yes ;; 404) echo no ;; *) echo "unknown ($code)" ;; esac
}
fail=0
for d in $(grep -vE '^[[:space:]]*(#|$)' "$here/../businesses.conf" | grep -oE '[a-z0-9-]+\.(ca|ink|rent|cards)' | sort -u); do
  zone=no; routing=no; workers=no
  if tok=$(cf_token_for "$d"); then
    z=$(curl -sS "$CF/zones?name=$d" -H "Authorization: Bearer $tok")
    zone=$(jq -r '.result[0].status // "no"' <<<"$z"); id=$(jq -r '.result[0].id // ""' <<<"$z")
    routing=$(curl -sS "$CF/zones/$id/email/routing" -H "Authorization: Bearer $tok" | jq -r 'if .success then (.result.enabled | tostring) else "key may not read it" end')
    acct=$(jq -r '.result[0].account.id // ""' <<<"$z")
    # the mail workers that hand customer emails to a site (REQ-142) need this right
    workers=$(curl -sS "$CF/accounts/$acct/workers/scripts" -H "Authorization: Bearer $tok" | jq -r 'if .success then "yes" else "no" end')
  fi
  echo "$d: registered $(registered "$d"); our Cloudflare zone $zone; name servers $(dns "$d" NS); mail goes to $(dns "$d" MX); mail routing on: $routing; key may see workers: $workers"
done
n=0
for t in "${CLOUDFLARE_API_TOKEN:-}" "${CLOUDFLARE_API_TOKEN_2:-}"; do
  n=$((n + 1)); [ -n "$t" ] || { echo "Cloudflare key $n: not set"; continue; }
  seen=$(curl -sS "$CF/zones?name=carmacars.ca" -H "Authorization: Bearer $t" | jq -r 'if .success then (.result | length) else "error" end')
  case "$seen" in 0) echo "Cloudflare key $n opens the CarmaCars domain: no" ;; error) echo "Cloudflare key $n: refused"; fail=1 ;; *) echo "::error::Cloudflare key $n opens the CarmaCars domain"; fail=1 ;; esac
done
exit $fail
