#!/usr/bin/env bash
# The server-health workflow's check (every 5 minutes, from GitHub, so it also sees a server that is down):
#   inside   over SSH, `almash health --no-alert`: every container, each app's /healthz, each database, disk, WAL
#            archiving, the age of each dump, the certificates (the server's own timer sends the hub alerts)
#   outside  https://<host>/api/health through Cloudflare for every slug in infra/server/live: ok, and the schema
#            the app expects equals the database's
# Writes one problem per line to the file given; exit 0 either way (the workflow decides what to email).
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
out="${1:?problems file}"; : > "$out"
inside=$(timeout 90 bash -c ". '$SERVER_DIR/lib.sh'; srv 'sudo almash health --quiet --no-alert'" 2>&1) && rc=0 || rc=$?
if grep -q '^health:' <<<"$inside"; then
  grep '^FAULT ' <<<"$inside" | sed 's/^FAULT /server: /' >> "$out" || true
  echo "::notice title=inside::$(grep '^health:' <<<"$inside")"
else
  probe=$(timeout 30 bash -c ". '$SERVER_DIR/lib.sh'; srv 'echo ssh-ok; id -un; sudo -n almash health --quiet --no-alert 2>&1 | tail -n 3'" 2>&1 | tail -n 5 | tr '\n' ' ' | cut -c1-300) || true
  echo "server: SSH or almash health did not answer (exit $rc): $(tail -n 2 <<<"$inside" | tr '\n' ' ' | cut -c1-200) probe: $probe" >> "$out"
fi
for s in $(grep -vE '^[[:space:]]*(#|$)' "$SERVER_DIR/live" 2>/dev/null || true); do
  if [ "$s" = hub ]; then h="hub.$(reg_field hub 8)"; else h=$(reg_field "$s" 8); fi
  [ -n "$h" ] || continue
  : > "$out.body"   # a site that does not answer must not show the answer of the site before it
  r=$(curl -sS -o "$out.body" -w '%{http_code} %{time_total}' --max-time 15 "https://$h/api/health" 2>/dev/null || echo "000 15")
  if [ "${r%% *}" = 200 ] && jq -e '.ok == true and ((.schema | tostring | tonumber? // -1) == (.db_schema | tostring | tonumber? // -2))' "$out.body" > /dev/null 2>&1; then
    echo "::notice title=outside::$h ok in ${r##* } s"
  else
    echo "$h/api/health answered ${r%% *}: $(head -c 160 "$out.body" 2>/dev/null | tr '\n' ' ')" >> "$out"
  fi
done
rm -f "$out.body"
exit 0
