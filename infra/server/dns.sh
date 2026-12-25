#!/usr/bin/env bash
# The DNS cutover of one app to the Almash server, through Cloudflare's API on the runner (server-dns workflow). The
# Cloudflare token never reaches the server.
#
#   dns.sh check <slug>            the server answers for each host of dns.conf, asked directly (curl --resolve):
#                                  /api/health ok on the site with schema = database schema, www redirects, Auth on api
#   dns.sh apply <slug> <out.json> check, then the records saved to out.json (A, AAAA, CNAME of each host and the
#                                  zone's SSL mode), replaced by one A record to the server (proxied, unless dns.conf says :dns-only), SSL "Full (strict)",
#                                  then /api/health through Cloudflare; a failure there restores out.json by itself
#   dns.sh rollback <slug> <file>  the records of <file> back (and the SSL mode), this server's records removed
#   dns.sh location <slug|live>    Cloudflare's managed transform "Add visitor location headers" on (REQ-112: the live map's
#                                  city and position) for the zone of <slug>, or of every slug in infra/server/live. Read
#                                  first, changed only when off; prints yes or no per zone. apply does it too
#   dns.sh email-text <slug|live>  Cloudflare's "Email Address Obfuscation" off: it rewrites each address in the page before
#                                  React starts, so the page is drawn twice and the link breaks. Same way of working as location
#
# Environment: CLOUDFLARE_API_TOKEN, optional CLOUDFLARE_API_TOKEN_2 for zones in a second account (Zone DNS Edit, Zone Settings Edit, Transform Rules Edit on the domains), SERVER_IP or infra/server/host.
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
CF=https://api.cloudflare.com/client/v4
# no filename globbing: dns.conf holds the wildcard host *
set -f
cf() { # cf <method> <path> [json]
  local out
  out=$(curl -sS -X "$1" "$CF$2" -H "Authorization: Bearer ${CF_TOKEN:-${CLOUDFLARE_API_TOKEN:?}}" -H 'content-type: application/json' ${3:+--data "$3"})
  jq -e '.success' <<<"$out" > /dev/null || { say "Cloudflare $1 $2: $(jq -c '.errors' <<<"$out" 2>/dev/null | cut -c1-300)"; return 1; }
  echo "$out"
}
summary() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && cat >> "$GITHUB_STEP_SUMMARY" || cat >&2; }

conf_names() { grep -vE '^[[:space:]]*(#|$)' "$SERVER_DIR/dns.conf" | awk -v s="$1" '$1 == s {for (i = 2; i <= NF; i++) print $i}'; }
# proxied <slug> <full name>: false for a name dns.conf marks :dns-only
proxied() { if conf_names "$1" | grep -qxF "${2%".$(reg_field "$1" 8)"}:dns-only"; then echo false; else echo true; fi; }
hosts() { # hosts <slug>: the full names of dns.conf
  local slug="$1" domain h
  domain=$(reg_field "$slug" 8); [ -n "$domain" ] || die "unknown slug $slug"
  for h in $(conf_names "$slug"); do
    h=${h%:dns-only}
    if [ "$h" = @ ]; then echo "$domain"; else echo "$h.$domain"; fi
  done
}
# the host that carries the app's /api/health
main_host() { if [ "$1" = hub ]; then echo "hub.$(reg_field hub 8)"; else reg_field "$1" 8; fi; }

health_ok() { # health_ok <json>
  jq -e '.ok == true and ((.schema // "x") | tostring | tonumber? // -1) == ((.db_schema // "y") | tostring | tonumber? // -2)' <<<"$1" > /dev/null 2>&1
}

cmd_check() {
  local slug="$1" ip h code body problems=()
  ip=$(server_ip)
  for h in $(hosts "$slug"); do
    # the target of customers' domains is no site of its own
    [ "$(proxied "$slug" "$h")" = true ] || continue
    case "$h" in
      \*.*) continue ;;
      www.*) code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$h:443:$ip" "https://$h/")
        [[ "$code" =~ ^30[178]$ ]] || problems+=("$h answered $code (expected a redirect)") ;;
      api.*) code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$h:443:$ip" "https://$h/auth/v1/health")
        [ "$code" = 200 ] || problems+=("$h/auth/v1/health answered $code") ;;
      *) body=$(curl -sk --max-time 15 --resolve "$h:443:$ip" "https://$h/api/health" || true)
        health_ok "$body" || problems+=("$h/api/health: ${body:0:200}") ;;
    esac
  done
  if [ "${#problems[@]}" -gt 0 ]; then printf '::error title=dns check::%s\n' "${problems[@]}"; return 1; fi
  say "$slug: the server answers for $(hosts "$slug" | tr '\n' ' ')"
}

zone_id() { cf GET "/zones?name=$1" | jq -r '.result[0].id // empty'; }

LOCATION_PERMISSION='Zone > Transform Rules > Edit'
# location_headers <domain>: prints "<domain>: yes" or "<domain>: no" and returns 1 for no. Uses CF_TOKEN and nothing else changes
location_headers() {
  local domain="$1" zone out on='[.result.managed_request_headers[]? | select(.id == "add_visitor_location_headers") | .enabled][0] == true'
  zone=$(zone_id "$domain") || zone=""
  if [ -z "$zone" ]; then say "$domain: no token can see this zone"
  elif out=$(cf GET "/zones/$zone/managed_headers") && jq -e "$on" <<<"$out" > /dev/null; then echo "$domain: yes"; return 0
  elif out=$(cf PATCH "/zones/$zone/managed_headers" '{"managed_request_headers":[{"id":"add_visitor_location_headers","enabled":true}],"managed_response_headers":[]}') &&
    jq -e "$on" <<<"$out" > /dev/null; then echo "$domain: yes (turned on now)"; return 0
  fi
  echo "$domain: no"
  echo "::warning title=visitor location::$domain: the live map gets no city or position. The Cloudflare API token that holds this zone needs $LOCATION_PERMISSION" >&2
  return 1
}

# email_text <domain>: "yes" when Cloudflare leaves the addresses of the pages alone
email_text() {
  local domain="$1" zone out on='.result.value == "off"'
  zone=$(zone_id "$domain") || zone=""
  if [ -z "$zone" ]; then say "$domain: no token can see this zone"
  elif out=$(cf GET "/zones/$zone/settings/email_obfuscation") && jq -e "$on" <<<"$out" > /dev/null; then echo "$domain: yes"; return 0
  elif out=$(cf PATCH "/zones/$zone/settings/email_obfuscation" '{"value":"off"}') && jq -e "$on" <<<"$out" > /dev/null; then echo "$domain: yes (changed now)"; return 0
  fi
  echo "$domain: no"
  echo "::warning title=email text::$domain: Cloudflare still rewrites email addresses. The API token that holds this zone needs Zone > Zone Settings > Edit" >&2
  return 1
}

# cmd_zones <function> <title> <slug|live>: one zone setting, read first and changed only when needed, for each domain once
cmd_zones() {
  local step="$1" title="$2" slugs="$3" s domains="" d out rc=0
  if [ "$slugs" = live ]; then slugs=$(grep -vE '^[[:space:]]*(#|$)' "${LIVE_FILE:-$SERVER_DIR/live}"); fi
  for s in $slugs; do d=$(reg_field "$s" 8); [ -n "$d" ] || die "unknown slug $s"; domains="$domains $d"; done
  out=$(for d in $(tr ' ' '\n' <<<"$domains" | sort -u); do
    CF_TOKEN=$(cf_token_for "$d") || CF_TOKEN=""
    "$step" "$d" || true
  done)
  echo "$out"
  { echo "### $title"; echo; sed 's/^/- /' <<<"$out"; echo; } | summary
  grep -q ': no$' <<<"$out" && rc=1
  return "$rc"
}

cmd_apply() {
  local slug="$1" out="$2" ip domain zone h recs prev_ssl body i a now want ok=""
  [ "${FORCE:-false}" = true ] || cmd_check "$slug" || die "$slug: the server is not ready for these names; nothing was changed"
  ip=$(server_ip); domain=$(reg_field "$slug" 8)
  CF_TOKEN=$(cf_token_for "$domain") || CF_TOKEN=""
  zone=$(zone_id "$domain"); [ -n "$zone" ] || die "the token cannot see the zone $domain"
  prev_ssl=$(cf GET "/zones/$zone/settings/ssl" | jq -r '.result.value')
  # 1. what is there now, saved before anything changes
  recs='[]'
  for h in $(hosts "$slug"); do
    recs=$(jq -c --argjson add "$(cf GET "/zones/$zone/dns_records?name=$h&per_page=100" | jq -c '[.result[] | select(.type == "A" or .type == "AAAA" or .type == "CNAME") | {type, name, content, proxied, ttl, comment}]')" '. + $add' <<<"$recs")
  done
  jq -n --arg slug "$slug" --arg zone "$zone" --arg domain "$domain" --arg ip "$ip" --arg ssl "$prev_ssl" --argjson records "$recs" \
    '{slug: $slug, domain: $domain, zone: $zone, server: $ip, ssl: $ssl, records: $records, at: (now | todate)}' > "$out"
  # 2. the switch: each name gets one A record to the server. An A record is changed in place and a right one is left alone,
  # so a live name never answers "not found" for a moment
  for h in $(hosts "$slug"); do
    now=$(cf GET "/zones/$zone/dns_records?name=$h&per_page=100" | jq -c '[.result[] | select(.type == "A" or .type == "AAAA" or .type == "CNAME")]')
    want=$(proxied "$slug" "$h")
    if jq -e --arg ip "$ip" --argjson p "$want" 'length == 1 and .[0].type == "A" and .[0].content == $ip and .[0].proxied == $p' <<<"$now" > /dev/null; then continue; fi
    body=$(jq -nc --arg n "$h" --arg ip "$ip" --argjson p "$want" '{type: "A", name: $n, content: $ip, proxied: $p, ttl: 1, comment: "Almash server (infra/server/dns.sh)"}')
    a=$(jq -r '[.[] | select(.type == "A")][0].id // empty' <<<"$now")
    if [ -n "$a" ]; then
      cf PATCH "/zones/$zone/dns_records/$a" "$body" > /dev/null || { say "$h could not be changed: restoring"; cmd_rollback "$slug" "$out"; die "$slug: DNS switch failed and was undone"; }
    fi
    for i in $(jq -r --arg a "$a" '.[] | select(.id != $a) | .id' <<<"$now"); do
      cf DELETE "/zones/$zone/dns_records/$i" > /dev/null
    done
    [ -n "$a" ] || cf POST "/zones/$zone/dns_records" "$body" > /dev/null || { say "$h could not be created: restoring"; cmd_rollback "$slug" "$out"; die "$slug: DNS switch failed and was undone"; }
  done
  [ "$prev_ssl" = strict ] || cf PATCH "/zones/$zone/settings/ssl" '{"value":"strict"}' > /dev/null || say "SSL mode not set to strict (the token needs Zone Settings Edit)"
  # 3. through Cloudflare now (its resolver, so the runner's DNS cache does not matter)
  h=$(main_host "$slug")
  for i in $(seq 1 24); do
    body=$(curl -sS --max-time 15 --doh-url https://1.1.1.1/dns-query "https://$h/api/health" 2>/dev/null || true)
    if health_ok "$body"; then ok=1; break; fi
    sleep 5
  done
  if [ -z "$ok" ]; then
    say "https://$h/api/health did not pass through Cloudflare within 2 minutes (${body:0:200}): rolling back"
    cmd_rollback "$slug" "$out"; die "$slug: switched and rolled back (see the step above)"
  fi
  location_headers "$domain" || say "$slug is live all the same"
  email_text "$domain" || say "$slug is live all the same"
  { echo "### DNS: $slug is live on the server"; echo; for h in $(hosts "$slug"); do echo "- $h -> $ip ($([ "$(proxied "$slug" "$h")" = true ] && echo proxied || echo DNS only))"; done
    echo "- SSL mode: strict (was $prev_ssl). Previous records kept in the run's artifact \`dns-$slug\` for a rollback"; echo; } | summary
}

cmd_rollback() {
  local slug="$1" file="$2" zone ip h i r
  [ -s "$file" ] || die "rollback: no saved records file ($file)"
  CF_TOKEN=$(cf_token_for "$(jq -r .domain "$file")") || CF_TOKEN=""
  zone=$(jq -r .zone "$file"); ip=$(jq -r .server "$file")
  for h in $(jq -r '.records[].name' "$file" | sort -u) $(hosts "$slug"); do
    for i in $(cf GET "/zones/$zone/dns_records?name=$h&type=A&content=$ip" | jq -r '.result[].id'); do cf DELETE "/zones/$zone/dns_records/$i" > /dev/null; done
  done
  while IFS= read -r r; do
    cf POST "/zones/$zone/dns_records" "$(jq -c 'del(.comment | nulls)' <<<"$r")" > /dev/null || say "could not restore $(jq -r '.type + " " + .name' <<<"$r")"
  done < <(jq -c '.records[]' "$file")
  cf PATCH "/zones/$zone/settings/ssl" "$(jq -c '{value: .ssl}' "$file")" > /dev/null || true
  { echo "### DNS: $slug rolled back"; echo; jq -r '.records[] | "- \(.type) \(.name) -> \(.content)\(if .proxied then " (proxied)" else "" end)"' "$file"; echo; } | summary
}

case "${1:-}" in
  check) cmd_check "${2:?slug}" ;;
  apply) cmd_apply "${2:?slug}" "${3:?out.json}" ;;
  rollback) cmd_rollback "${2:?slug}" "${3:?records.json}" ;;
  location) cmd_zones location_headers "Visitor location headers" "${2:?slug or live}" ;;
  email-text) cmd_zones email_text "Email addresses left as written" "${2:?slug or live}" ;;
  *) echo "usage: dns.sh check <slug> | location <slug|live> | email-text <slug|live> | apply <slug> <out.json> | rollback <slug> <records.json>" >&2; exit 2 ;;
esac
