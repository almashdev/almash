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
# what each zone does to robots (REQ-155): a switch here can shut out a search engine and no page of ours would show it
for d in $(grep -vE '^[[:space:]]*(#|$)' "$here/../businesses.conf" | grep -oE '[a-z0-9-]+\.(ca|ink|rent|cards)' | sort -u); do
  tok=$(cf_token_for "$d") || continue
  read_cf() { curl -sS -m 20 "$CF/zones/$id/$1" -H "Authorization: Bearer $tok" | jq -c "if .success then ($2) else \"key may not read it\" end" 2>/dev/null; }
  id=$(curl -sS "$CF/zones?name=$d" -H "Authorization: Bearer $tok" | jq -r '.result[0].id // ""'); [ -n "$id" ] || continue
  echo "$d robots: bots $(read_cf bot_management '.result'); security level $(read_cf settings/security_level .result.value); browser check $(read_cf settings/browser_check .result.value); own rules $(read_cf rulesets/phases/http_request_firewall_custom/entrypoint '[.result.rules[]? | {action, enabled, about_robots: (.expression | test("bot|user_agent"))}]'); cache rules $(read_cf rulesets/phases/http_request_cache_settings/entrypoint '[.result.rules[]? | .enabled]')"
  q=$(jq -nc --arg z "$id" --arg from "$(date -u -d '23 hours ago' +%FT%TZ)" '{query: "query($z:String!,$from:Time!){viewer{zones(filter:{zoneTag:$z}){httpRequestsAdaptiveGroups(limit:60,filter:{datetime_geq:$from,userAgent_like:\"%bot%\"},orderBy:[count_DESC]){count dimensions{userAgent edgeResponseStatus cacheStatus}}}}}", variables: {z: $z, from: $from}}')
  curl -sS -m 30 "$CF/graphql" -H "Authorization: Bearer $tok" -H 'content-type: application/json' --data "$q" |
    jq -r 'if .errors then "  a day of robots at Cloudflare: key may not read it" else (.data.viewer.zones[0].httpRequestsAdaptiveGroups // [] | map({n: .count, b: ((.dimensions.userAgent | ascii_downcase | capture("(?<b>[a-z-]*bot)").b) // "?"), s: .dimensions.edgeResponseStatus}) | group_by([.b, .s])[] | "  \(.[0].b) \(.[0].s): \(map(.n) | add)") end' 2>/dev/null
done
n=0
for t in "${CLOUDFLARE_API_TOKEN:-}" "${CLOUDFLARE_API_TOKEN_2:-}"; do
  n=$((n + 1)); [ -n "$t" ] || { echo "Cloudflare key $n: not set"; continue; }
  seen=$(curl -sS "$CF/zones?name=carmacars.ca" -H "Authorization: Bearer $t" | jq -r 'if .success then (.result | length) else "error" end')
  case "$seen" in 0) echo "Cloudflare key $n opens the CarmaCars domain: no" ;; error) echo "Cloudflare key $n: refused"; fail=1 ;; *) echo "::error::Cloudflare key $n opens the CarmaCars domain"; fail=1 ;; esac
done
exit $fail
