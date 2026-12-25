#!/usr/bin/env bash
# Test of server/health.sh: a check that lands during a release waits and looks again; trouble that lasts is still reported.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-health.XXXXXX); trap 'rm -rf "$W"' EXIT
cp -r "$ROOT/server" "$W/server"; echo ajar > "$W/server/live"; mkdir "$W/bin"
cat > "$W/server/lib.sh" <<X
SERVER_DIR="$W/server"
srv() { if [ -e "$W/fault" ] && [ "\$(cat "$W/n" 2>/dev/null || echo 0)" -lt "\$(cat "$W/fault")" ]; then echo 'FAULT container x is restarting'; fi; echo 'health: 1 ok'; }
reg_field() { echo site.example.test; }
X
# the fake curl counts the looks and answers with the site's schema of that look
cat > "$W/bin/curl" <<X
#!/usr/bin/env bash
n=\$((\$(cat "$W/n" 2>/dev/null || echo 0) + 1)); echo \$n > "$W/n"
while [ \$# -gt 0 ]; do [ "\$1" = -o ] && o=\$2; shift; done
site=\$(cat "$W/old"); [ \$n -le \$(cat "$W/until") ] || site=0130
echo "{\"ok\":true,\"schema\":\"\$site\",\"db_schema\":\"0130\"}" > "\$o"; echo '200 0.1'
X
chmod +x "$W/bin/curl"
try() { # name, looks with a wrong schema, the wrong schema, looks with a container fault, expected looks, expected report
  rm -f "$W/n"; echo "$2" > "$W/until"; echo "$3" > "$W/old"; echo "$4" > "$W/fault"
  PATH="$W/bin:$PATH" HEALTH_WAIT=0 bash "$W/server/health.sh" "$W/out" > "$W/log"
  [ "$(cat "$W/n")" = "$5" ] || { echo "FAIL $1: $(cat "$W/n") looks, expected $5"; cat "$W/log"; exit 1; }
  if [ -z "$6" ]; then [ ! -s "$W/out" ] || { echo "FAIL $1: reported"; cat "$W/out"; exit 1; }
  else grep -q "$6" "$W/out" || { echo "FAIL $1: not reported"; cat "$W/out"; exit 1; }; fi
  echo "ok $1"
}
try 'all well: one look' 0 0130 0 1 ''
try 'a release under way: waits, no report' 4 0128 0 5 ''
try 'a release that stopped half way is reported' 99 0128 0 12 'runs an older release than its database'
try 'a container that restarts: no report' 0 0130 1 2 ''
try 'a container that stays down is reported after 3 looks' 0 0130 99 3 'container x is restarting'
try 'a site newer than its database is reported after 3 looks' 99 0131 0 3 'answered 200'
echo 'health wait test passed'
