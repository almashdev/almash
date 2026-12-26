# shellcheck shell=bash
# almash job ajar invites-compare (almash-invites-compare.timer, every morning; REQ-105). Ajar and Boook never invite one business within
# 30 days of each other (kit sql/invite-who.sql.tmpl). Each gets the hashes of the other's list; no name, no address and no hash is printed.
# Both are made stricter first, so a stop half way never leaves both free to write.
invites_compare() {
  # shellcheck disable=SC2016
  local a b one ready='select to_regprocedure($$app.invite_domains()$$) is not null and to_regprocedure($$app.invite_compare(text,jsonb,jsonb)$$) is not null'
  a=$(reg_get ajar db); b=$(reg_get boook db)
  for one in "$a" "$b"; do
    case "$(pg_super "$one" -At <<<"$ready" 2> /dev/null)" in
      t) ;;
      f) echo "$one cannot compare yet: nothing was changed"; return 0 ;;
      *) invites_compare_failed ;;
    esac
  done
  local rc=0 w; w=$(mktemp -d)
  invites_compare_run "$a" "$b" "$w" || rc=$?
  rm -rf "$w"
  [ "$rc" = 0 ] || invites_compare_failed
  job_run invites-compare ajar ok '{}'
  alert invites-compare clear "recovered: Ajar and Boook compare who they invite"
}

# each line ends with || return: a function that is asked "did it work?" does not stop by itself
invites_compare_run() { # invites_compare_run <ajar db> <boook db> <work folder>
  local a="$1" b="$2" w="$3" one step
  mask_run pg_super "$a" -At <<<'select app.invite_domains()' > "$w/a" || return 1
  mask_run pg_super "$b" -At <<<'select app.invite_domains()' > "$w/b" || return 1
  # nothing but hashes and days goes into the statements below
  for one in a b; do
    jq -e 'length > 0 and all(to_entries[]; (.key | test("^[0-9a-f]{64}$")) and (.value == null or (.value | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$"))))' "$w/$one" > /dev/null || return 1
  done
  for step in tighten replace; do
    { printf "select 'ajar %s ' || app.invite_compare('%s', '" "$step" "$step"; cat "$w/a"; printf "', '"; cat "$w/b"; echo "')::text"; } | mask_run pg_super "$a" -At || return 1
    { printf "select 'boook %s ' || app.invite_compare('%s', '" "$step" "$step"; cat "$w/b"; printf "', '"; cat "$w/a"; echo "')::text"; } | mask_run pg_super "$b" -At || return 1
  done
}

invites_compare_failed() {
  job_run invites-compare ajar failed '{}'
  alert invites-compare fault "Ajar and Boook could not compare who they invite: businesses new to a list wait, and after 7 days all others take turns"
  die "invites-compare failed"
}
