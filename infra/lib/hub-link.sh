# shellcheck shell=bash
# almash job hub hub-check | hub-link: is each business connected to the hub, and connecting it (spec 7.1).
# Sourced by bin/almash after common.sh. The signing secrets are made on this server and never printed.

# hub_link_names <slug>: the settings a business reads its keys from: id and secret for calls from the hub, then for calls to it
hub_link_names() {
  case "$1" in
    ajar) echo "INTERNAL_KEY_ID INTERNAL_KEY_SECRET BIZ_TO_HUB_KEY_ID BIZ_TO_HUB_KEY_SECRET" ;;
    zillions) echo "INTERNAL_KEY_ID INTERNAL_KEY_SECRET HUB_CALL_KEY_ID HUB_CALL_SECRET" ;;
    adrunners) echo "HUB_KEY_ID HUB_KEY_SECRET BIZ_KEY_ID BIZ_KEY_SECRET" ;;
    *) echo "INTERNAL_KEY_ID INTERNAL_KEY_SECRET HUB_KEY_ID HUB_KEY_SECRET" ;;
  esac
}
hub_link_title() {
  case "$1" in cleanguys) echo CleanGuys ;; adrunners) echo AdRunners ;; tokenrocket) echo TokenRocket ;; buyback) echo "BuyBack Program" ;; *) echo "${1^}" ;; esac
}
# hub_link_plan: every business as JSON. A key id counts only when its secret is set beside it.
hub_link_plan() {
  local s f n live
  for s in $(reg_slugs); do
    [ "$(reg_get "$s" kind)" = biz ] || continue
    f=$(env_file "$s"); read -ra n <<< "$(hub_link_names "$s")"
    live=false; grep -qxF "$s" "$SHARE/server/live" 2>/dev/null && live=true
    jq -nc --arg slug "$s" --arg name "$(hub_link_title "$s")" --arg domain "$(reg_get "$s" domain)" --argjson live "$live" \
      --arg in "$([ -z "$(env_get "$f" "${n[1]}")" ] || env_get "$f" "${n[0]}")" \
      --arg out "$([ -z "$(env_get "$f" "${n[3]}")" ] || env_get "$f" "${n[2]}")" '$ARGS.named'
  done | jq -s .
}
# hub_link_store <answer file>: puts each new key into its business's settings; prints the slugs that changed
hub_link_store() {
  local s side id secret f n i
  while read -r s side id secret; do
    [ -n "$secret" ] || continue
    f=$(env_file "$s"); read -ra n <<< "$(hub_link_names "$s")"
    if [ "$side" = in ]; then i=0; else i=2; fi
    # the secret first: stopped between the two, the old id is retired in the hub and the next run makes a new pair
    env_set "$f" "${n[$((i + 1))]}" "$secret"; env_set "$f" "${n[$i]}" "$id"
    echo "$s"
  done < "$1" | sort -u
}
# hub_link_addresses <slug>: the hub's addresses, where a business was never told them; prints the slug when one was missing
hub_link_addresses() {
  local f k v changed=""
  f=$(env_file "$1")
  while read -r k v; do
    [ -n "$(env_get "$f" "$k")" ] || { env_set "$f" "$k" "$v"; changed=1; }
  done <<< "HUB_INTERNAL_URL http://hub-web:3000
HUB_PUBLIC_URL https://hub.almash.ca
HUB_ISSUER https://hub.almash.ca"
  [ -z "$changed" ] || echo "$1"
}

# hub_link <check|link> <dir with hub-link.mjs>
hub_link() {
  local mode="$1" dir="$2" s failed=""
  hub_link_plan > "$dir/plan.json"
  jq -r '.[] | "\(.slug): key from the hub \(if .in == "" then "missing" else "set" end), key to the hub \(if .out == "" then "missing" else "set" end)"' "$dir/plan.json"
  for s in $(jq -r '.[].slug' "$dir/plan.json"); do
    echo "$s: hub address $([ -n "$(env_get "$(env_file "$s")" HUB_INTERNAL_URL)" ] && echo set || echo missing)"
  done
  install -m 600 /dev/null "$dir/answer"; install -m 600 /dev/null "$dir/enc.env"
  [ "$mode" = check ] || printf 'export HUB_KEY_ENC=%q\n' "$(env_get "$(env_file hub)" HUB_KEY_ENC)" > "$dir/enc.env"
  local rc=0
  job_run_node hub "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; . ./enc.env; node hub-link.mjs $mode plan.json answer" || rc=$?
  rm -f "$dir/enc.env"
  [ "$mode" = link ] || { rm -f "$dir/answer"; return "$rc"; }
  # the sites still to restart are remembered until each has restarted, so a run that stopped is finished by the next one
  install -d -m 700 "$STATE"
  hub_link_store "$dir/answer" >> "$STATE/hub-link.pending"; rm -f "$dir/answer"
  for s in $(jq -r '.[].slug' "$dir/plan.json"); do hub_link_addresses "$s" >> "$STATE/hub-link.pending"; done
  for s in $(sort -u "$STATE/hub-link.pending"); do
    # a running site reads its settings at start: the same version starts beside the old one, then takes over. Its version
    # is read inside the deploy lock, so a deploy that was under way is never undone.
    if [ ! -f "$STATE/web-$s.tag" ]; then echo "$s: connected; its site is not running yet"
    elif ( deploy_lock "$s"; web_start "$s" "$(cat "$STATE/web-$s.tag")" ); then echo "$s: connected and restarted"
    else echo "$s: connected, the restart failed (the old one keeps serving): run this job again"; failed=1; continue; fi
    sed -i "/^$s\$/d" "$STATE/hub-link.pending"
  done
  [ "$rc" = 0 ] || die "hub-link: the hub was not reached for every business; run it again"
  [ -z "$failed" ]
}
