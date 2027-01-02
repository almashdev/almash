#!/usr/bin/env bash
# REQ-050: the keys of the sites' agents (infra/agents/site-agents.sh). A key is made once and kept, a lost one is made again, only its
# hash reaches the database, a site without agents is skipped, and PiggyBank is never on this server's list. The database is a stand-in.
set -euo pipefail
cd "$(dirname "$0")/../.."
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
cat > "$T/psql" <<'S'
#!/usr/bin/env bash
db="" h=""; while [ $# -gt 0 ]; do case "$1" in -d) db="$2"; shift ;; -v) h="${2#h=}"; shift ;; esac; shift; done
q="$(cat)"; T="$(dirname "$0")"
case "$q" in
  *to_regclass*) [ "$db" = later ] && echo f || echo t ;;
  *information_schema*) [ "$db" != five ] || echo 'gone_to is null' ;;
  *) printf '%s %s\n' "$db" "$q" >> "$T/asked"; [ "$db" != broke ] || exit 3 ;;&
  *_agent_setup_make*) printf '%s\n' "$h" >> "$T/sent"; for r in sales guest_support; do n="$(sed -n "s/.*\"$r\":\"\([0-9a-f]*\)\".*/\1/p" <<<"$h")"; [ -z "$n" ] || echo "$n" > "$T/hash.$r"; done ;;
  *_agent_switch*) ;;
  *gone_to*key_hash* | *key_hash*gone_to*) echo "sales|$(cat "$T/hash.sales" 2>/dev/null || true)" ;;
  *key_hash*) for r in guest_support sales; do echo "$r|$(cat "$T/hash.$r" 2>/dev/null || true)"; done ;;
esac
S
chmod +x "$T/psql"
printf 'ALMASH_HUB=x\n' > "$T/agents.env"
run() { APP="$T" PSQL="$T/psql" SITES="shop=shop=shop.example.test later=later=later.example.test" infra/agents/site-agents.sh keys; }
fail() { echo "FAIL: $1"; exit 1; }
out="$(run)"
grep -q 'later: its database has no agents yet, skipped' <<<"$out" || fail "a site without agents"
[ "$(grep -cE '^ALMASH_SITEKEY_SHOP__(SALES|GUEST_SUPPORT)=agk_[0-9a-f]{64}$' "$T/agents.env")" = 2 ] || fail "two keys"
grep -qx 'ALMASH_SITE_SHOP=https://shop.example.test' "$T/agents.env" && grep -qx 'ALMASH_HUB=x' "$T/agents.env" || fail "the address, and what was there"
[ "$(stat -c %a "$T/agents.env")" = 600 ] || fail "mode 600"
if grep -q agk_ "$T/sent" || grep -q agk_ <<<"$out"; then fail "a secret left the file"; fi
was="$(sort "$T/agents.env")"; run > /dev/null
[ "$was" = "$(sort "$T/agents.env")" ] && [ "$(wc -l < "$T/sent")" = 1 ] || fail "a second run changes nothing"
sales="$(grep SALES "$T/agents.env")"; sed -i '/GUEST/d' "$T/agents.env"; run > /dev/null
grep -qxF "$sales" "$T/agents.env" && grep -q GUEST_SUPPORT "$T/agents.env" || fail "only the lost key is made again"
if grep -E '^SITES=' infra/server/agents.sh | grep -qi piggy; then fail "PiggyBank is on this server's list"; fi
grep -qE '^CREDIT=10 ' infra/server/agents.sh || fail "the month's limit is 10 dollars"
rc=0; out="$(APP="$T" PSQL="$T/psql" SITES="broke=broke=broke.example.test shop=shop=shop.example.test" infra/agents/site-agents.sh off 2>&1)" || rc=$?
[ "$rc" = 1 ] && grep -q 'FAILED for: broke' <<<"$out" && grep -q 'shop: all switched off' <<<"$out" && grep -q 'hub: all switched off' <<<"$out" || fail "off reaches every site and the hub when one fails"
out="$(APP="$T" PSQL="$T/psql" HUB=0 SITES="shop=shop=shop.example.test" infra/agents/site-agents.sh off)"
grep -q 'shop: all switched off' <<<"$out" && ! grep -q '^\[agents\] hub' <<<"$out" || fail "one site alone leaves the hub as it is"
out="$(APP="$T" PSQL="$T/psql" HUB=1 SITES="" infra/agents/site-agents.sh off)"
[ "$out" = "[agents] hub: all switched off" ] || fail "the hub alone"
# REQ-162: a role that became a desk of another agent loses its line and its key, and no switch is asked for it
sed 's/SHOP/FIVE/' <<<"$sales" >> "$T/agents.env"; echo "ALMASH_SITEKEY_FIVE__GUEST_SUPPORT=agk_old" >> "$T/agents.env"; n="$(wc -l < "$T/sent")"
five() { APP="$T" PSQL="$T/psql" HUB=0 SITES="five=five=five.example.test" infra/agents/site-agents.sh "$1"; }
out="$(five keys)"
! grep -q 'FIVE__GUEST_SUPPORT' "$T/agents.env" && grep -q '^ALMASH_SITEKEY_FIVE__SALES=' "$T/agents.env" || fail "the line of a desk goes, the agent's stays"
grep -q 'SHOP__GUEST_SUPPORT' "$T/agents.env" || fail "the lines of another site stay"
[ "$(wc -l < "$T/sent")" = $((n + 1)) ] && [ "$(tail -1 "$T/sent")" = '{}' ] || fail "the database ends the old key, no new one is made"
grep -q 'five: keys unchanged, removed 1 old' <<<"$out" || fail "what it did: $out"
five keys | grep -qx '\[agents\] five: keys unchanged' || fail "a second run changes nothing"
five on > /dev/null; five off > /dev/null
[ "$(grep -c '^five select app._agent_switch.*gone_to is null$' "$T/asked")" = 2 ] || fail "on and off name the agents only"
! grep -q '^shop.*gone_to is null' "$T/asked" || fail "a site without the five agents is asked as before"
echo "site-agents: ok"
