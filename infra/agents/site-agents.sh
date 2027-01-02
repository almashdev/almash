#!/usr/bin/env bash
# Almash REQ-050: the role agents of the businesses' own sites, on the server (root). Each site's database holds its agents
# (kit sql/role-agents.sql.tmpl); a site whose database does not have them yet is skipped and picked up by the next run.
#   site-agents.sh keys     a key for every agent that has none, or whose key the site does not know; the other keys stay. A role that is a
#                           desk of another agent (REQ-162, app.agent_role.gone_to) gets none, and its old line goes
#   site-agents.sh on       switches on every agent that has passed its academy, on the sites and in the hub; its desks go with it
#   site-agents.sh off      switches all of them off
#   site-agents.sh status   each agent: switched on, trained, and the items of the last 7 days, and the steps of the last 12 items (tool names, counts and why a step was refused: the rule's own words, with numbers, names, links and quotes taken out)
# An agk_ secret per agent; only its SHA-256 goes to the database, the secret only to $APP/agents.env (root, mode 600).
# HUB=0 leaves the hub's own agents as they are (a switch for one site).
# Usage: APP=/opt/almash/agents SITES="ajar=ajar=ajar.rent boook=boook=boook.ca" site-agents.sh keys   (business=database=domain)
set -euo pipefail
: "${APP:?}" "${SITES?}"
PSQL="${PSQL:-docker exec -i -u postgres postgres psql -X -q -At -v ON_ERROR_STOP=1 -h /var/run/postgresql -U supabase_admin}"
ENVF="$APP/agents.env"
sha() { printf %s "$1" | sha256sum | cut -d' ' -f1; }
has() { [ "$($PSQL -d "$1" <<<"select to_regclass('app.agent_role') is not null" 2>/dev/null || true)" = t ]; }
keys_of() { # business database domain
  local biz="$1" db="$2" domain="$3" json="{" sep="" lines="" made="" role hash name old s keep=" " stale=""
  while IFS='|' read -r role hash; do
    [ -n "$role" ] || continue
    [[ "$role" =~ ^[a-z_]+$ ]] || { echo "[agents] bad role name" >&2; exit 1; }
    name="ALMASH_SITEKEY_${biz^^}__${role^^}"
    keep="$keep$name "
    old="$(sed -n "s/^$name=//p" "$ENVF" | tail -1)"
    if [ -n "$old" ] && [ "$(sha "$old")" = "$hash" ]; then continue; fi
    s="agk_$(openssl rand -hex 32)"
    json="$json$sep\"$role\":\"$(sha "$s")\""; sep=","; made="$made $role"
    lines="$lines$name=$s"$'\n'
  done < <($PSQL -d "$db" <<<"select role, coalesce(key_hash, '') from app.agent_role ${five:+where $five} order by role")
  [ "$keep" != " " ] || { echo "[agents] $biz: its agents could not be read" >&2; exit 1; }
  while read -r name; do [[ "$keep" == *" $name "* ]] || stale="$stale $name"; done < <(sed -n "s/^\(ALMASH_SITEKEY_${biz^^}__[A-Z_]*\)=.*/\1/p" "$ENVF")
  # also without a new key: the key of a role that became a desk ends here
  if [ -n "$made$stale" ]; then
    $PSQL -d "$db" -v h="$json}" > /dev/null <<'SQL'
select app._agent_setup_make(:'h'::jsonb);
SQL
  fi
  umask 077
  { awk -F= -v drop="$(printf %s "$lines" | cut -d= -f1 | tr '\n' ' ')ALMASH_SITE_${biz^^}$stale " 'BEGIN { n = split(drop, d, " "); for (i = 1; i <= n; i++) x[d[i]] = 1 } !($1 in x)' "$ENVF"
    printf 'ALMASH_SITE_%s=https://%s\n%s' "${biz^^}" "$domain" "$lines"; } > "$ENVF.new"
  install -m 600 "$ENVF.new" "$ENVF"; rm -f "$ENVF.new"
  echo "[agents] $biz: $([ -n "$made" ] && echo "new keys for$made" || echo "keys unchanged")$([ -z "$stale" ] || echo ", removed $(wc -w <<<"$stale") old")"
}

one_site() { # action business=database=domain
  local biz db domain
  IFS='=' read -r biz db domain <<<"$2"
  [[ "$biz" =~ ^[a-z]+$ && "$db" =~ ^[a-z_]+$ && "$domain" =~ ^[a-z0-9.-]+$ ]] || { echo "[agents] bad site: $2" >&2; exit 1; }
  if ! has "$db"; then echo "[agents] $biz: its database has no agents yet, skipped"; return; fi
  # a site with the five agents (REQ-162) has desks: they have no key and no switch of their own
  local five; five="$($PSQL -d "$db" <<<"select 'gone_to is null' from information_schema.columns where table_schema = 'app' and table_name = 'agent_role' and column_name = 'gone_to'")"
  case "$1" in
    keys) keys_of "$biz" "$db" "$domain" ;;
    on) $PSQL -d "$db" > /dev/null <<<"select app._agent_switch(role, true) from app.agent_role where not enabled and key_hash is not null and app._agent_trained(role) ${five:+and $five}"
        echo "[agents] $biz switched on: $($PSQL -d "$db" <<<"select count(*) filter (where enabled) || ' of ' || count(*) from app.agent_role ${five:+where $five}")" ;;
    off) $PSQL -d "$db" > /dev/null <<<"select app._agent_switch(role, false) from app.agent_role where enabled ${five:+and $five}"; echo "[agents] $biz: all switched off" ;;
    status) $PSQL -d "$db" <<<"select '$biz ' || r.role || coalesce(' (desk of ' || (to_jsonb(r) ->> 'gone_to') || ')', '') || ': ' || case when r.enabled then 'on' else 'off' end || ', ' || case when app._agent_trained(r.role) then 'trained' else 'not trained' end || ', last 7 days: ' || coalesce((select string_agg(q.status || ' ' || q.n, ', ') from (select status, count(*) as n from app.agent_item i where i.role = r.role and i.created_at > now() - interval '7 days' group by 1 order by 1) q), 'nothing') from app.agent_role r order by r.role"
        # what the last items did: tool names, counts and the rule that refused a step, never what somebody wrote (these logs are public)
        $PSQL -d "$db" <<<"select '$biz ' || i.number || ' ' || i.role || ', ' || i.source || ' ' || regexp_replace(i.kind, '[^a-z_]', '', 'g') || ', ' || i.status || ': ' || coalesce((select string_agg(q.state || ' ' || q.tool || ' ' || q.n, ', ' order by q.first) from (select c.state, c.tool, count(*) as n, min(c.id) as first from app.agent_call c where c.item_id = i.id group by 1, 2) q), 'no tool used') || coalesce((select ' | why refused: ' || string_agg(left(regexp_replace(regexp_replace(regexp_replace(c.answer, '[:\"].*', ''), '\S*[0-9@/]\S*', '#', 'g'), '(?<=[a-z,] )[A-Z]\S*', '*', 'g'), 110), ' ; ' order by c.id) from app.agent_call c where c.item_id = i.id and c.state = 'refused'), '') from app.agent_item i order by i.created_at desc limit 12" ;;
  esac
}
hub_too() { case "$1" in
  on) $PSQL -d hub <<<"update hub.agent_role set enabled = true, updated_at = now() where not enabled and app._agent_trained(role)"; echo "[agents] hub switched on: $($PSQL -d hub <<<"select count(*) filter (where enabled) || ' of ' || count(*) from hub.agent_role")" ;;
  off) $PSQL -d hub <<<"update hub.agent_role set enabled = false, updated_at = now() where enabled"; echo "[agents] hub: all switched off" ;;
esac; }

case "${1:-}" in keys | on | off | status) ;; *) echo "usage: site-agents.sh keys | on | off | status" >&2; exit 1 ;; esac
touch "$ENVF"
# Each site by itself: one that fails is named, and the others and the hub still get their turn (off must reach every one).
failed=""
for x in $SITES; do
  set +e; (set -e; one_site "$1" "$x"); rc=$?; set -e
  [ "$rc" = 0 ] || failed="$failed ${x%%=*}"
done
rc=0
if [ "${HUB:-1}" = 1 ]; then set +e; (set -e; hub_too "$1"); rc=$?; set -e; fi
[ "$rc" = 0 ] || failed="$failed hub"
[ -z "$failed" ] || { echo "[agents] FAILED for:$failed" >&2; exit 1; }
