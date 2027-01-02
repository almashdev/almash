# shellcheck shell=bash
# almash job <slug> <name> <dir> (sourced by bin/almash). Runs one allowlisted data job for a business inside a
# throwaway node container sharing the database's network namespace: <dir> holds the files the server-job workflow shipped
# (infra/server/jobs.conf lists them). The job connects as the business's migrator role acting as its owner; the
# password is read here and never printed. Add a job by adding a case below AND a line in infra/server/jobs.conf.

job_run_node() { # job_run_node <slug> <dir> <shell script run in /job>
  local s="$1" dir="$2" script="$3" code db pw
  code=$(reg_get "$s" code); db=$(reg_get "$s" db); pw=$(role_password "$s" migrator)
  [ -n "$pw" ] || die "no password stored for ${code}_migrator"
  # the migrator may connect only from 127.0.0.1 (pg_hba): share the database's network namespace
  local net host port=5432
  if [ "$PG_MODE" = local ]; then net=host; port="$ALMASH_PG_PORT"; else net="container:$PG_CONTAINER"; fi
  host=127.0.0.1
  docker run --rm --network "$net" -v "$dir:/job" -w /job \
    -e "DATABASE_URL=postgres://${code}_migrator:${pw}@${host}:${port}/${db}?options=-c%20role%3D${code}_owner" \
    node:22-bookworm-slim sh -ec "$script"
}

# An import that a timer runs from the installed files: only a release not imported yet is imported, a failure alerts and changes nothing.
monthly_import() { # monthly_import <slug> <job> <alert name> <dir> <script> <what it is> <folders of dir it needs>
  local s="$1" name="$2" key="$3" dir="$4" script="$5" what="$6" folders="$7" f work out="" last rc=0
  local seen="$STATE/overture-$s.release"
  last=$(cat "$seen" 2>/dev/null || true); [[ "$last" =~ ^[0-9.-]*$ ]] || last=""
  work=$(mktemp -d)
  # a missing folder is a failure that alerts, like any other
  for f in $folders; do mkdir -p "$work/$(dirname "$f")"; cp -R "$dir/$f" "$work/$f" || rc=1; done
  if [ "$rc" = 0 ]; then out=$(job_run_node "$s" "$work" "export LAST_RELEASE='$last'; $script") || rc=$?; fi
  rm -rf "$work"; out=$(tail -n 1 <<<"$out")
  if [ "$rc" != 0 ] || ! jq -e 'type == "object"' <<<"$out" > /dev/null 2>&1; then
    job_run "$name" "$s" failed '{}'
    alert "$key-$s" fault "$what failed: nothing was changed, it tries again next week"
    die "$name failed"
  fi
  if jq -e 'has("live_now")' <<<"$out" > /dev/null; then jq -r .release <<<"$out" > "$seen"; fi
  job_run "$name" "$s" ok "$out"
  alert "$key-$s" clear "recovered: $what"
  echo "$out"
}

# The staff bug reports of a site by state, as "new 2, fixed 14", with the report numbers of the open ones. Never their words.
bug_counts() { # bug_counts <slug>
  local db t; db=$(reg_get "$1" db)
  t=$(pg_super "$db" -At <<<"select coalesce(to_regclass('app.bug_report'), to_regclass('hub.bug_report'))::text" 2>/dev/null) || { echo "unknown, the database does not answer"; return 0; }
  [ -n "$t" ] || { echo "no such table"; return 0; }
  pg_super "$db" -At <<<"select coalesce(string_agg(status || ' ' || n || case when status in ('new', 'triaged') then ' (numbers ' || nums || ')' else '' end, ', ' order by status), 'none ever')
    from (select status, count(*) n, string_agg(number::text, ' ' order by number) nums from $t group by status) x" 2>/dev/null || echo "unknown, the table could not be read"
}

# Are the uploaded files the records name on this server? Counts only.
file_counts() { # file_counts <slug>
  local s="$1" db dir c inside=0 d keys n=0 gone=0 k
  db=$(reg_get "$s" db); dir=$(files_dir "$s"); c="$s-web-$(web_color "$s")"
  for d in $(files_inside "$c" 2>/dev/null); do inside=$((inside + $(docker exec "$c" find "$d" -type f ! -name '*.type' | wc -l))); done
  keys=$(pg_super "$db" -At 2>/dev/null <<<"select unnest(xpath('/table/row/k/text()', query_to_xml(format('select storage_key as k from %I.%I where storage_key is not null%s', c.table_schema, c.table_name,
      case when exists (select from information_schema.columns p where p.table_schema = c.table_schema and p.table_name = c.table_name and p.column_name = 'purged_at') then ' and purged_at is null' else '' end), false, false, '')))::text
    from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.column_name = 'storage_key' and t.table_type = 'BASE TABLE'") || { echo "unknown, the database does not answer"; return 0; }
  while IFS= read -r k; do [ -n "$k" ] || continue; n=$((n + 1)); [ -f "$dir/$k" ] || gone=$((gone + 1)); done < <(sort -u <<<"$keys")
  echo "$([ -d "$dir" ] && find "$dir" -type f ! -name '*.type' | wc -l || echo 0) on the server, $inside inside the container; records name $n, $gone of them not on the server"
}
# Records of a card processor other than the live one, by table. Counts only.
processor_counts() { # processor_counts <slug>
  pg_super "$(reg_get "$1" db)" -At 2>/dev/null <<<"select coalesce(string_agg(t || ' ' || p || ' ' || n, ', ' order by t, p), 'none') from (
    select c.table_name t, unnest(xpath('/table/row/p/text()', x))::text p, unnest(xpath('/table/row/n/text()', x))::text n from information_schema.columns c join information_schema.tables b using (table_schema, table_name),
      lateral query_to_xml(format('select provider as p, count(*) as n from %I.%I where provider is not null group by 1', c.table_schema, c.table_name), false, false, '') x
     where c.column_name = 'provider' and c.table_name ~ '(pay|tip|hold|deposit|refund|charge)' and c.data_type = 'text' and b.table_type = 'BASE TABLE') q" || echo "unknown, the database does not answer"
}

# The card payments of a site as counts by kind, state and what they were for. No amount, no number of a job and no name.
payment_counts() { # payment_counts <slug>
  local db t; db=$(reg_get "$1" db)
  t=$(pg_super "$db" -At <<<"select to_regclass('app.payment')::text" 2>/dev/null) || { echo "unknown, the database does not answer"; return 0; }
  [ -n "$t" ] || { echo "no such table"; return 0; }
  pg_super "$db" -At <<<"select coalesce(string_agg(what || ' ' || n, ', ' order by what), 'none ever')
    from (select kind || ' ' || status || ' ' || coalesce(substring(reference from '^[A-Z]+-([A-Z]+)-'), 'other') what, count(*) n from $t where method = 'card' group by 1) x" 2>/dev/null || echo "unknown, the table could not be read"
}

cmd_job() {
  local s="${1:-}" name="${2:-}" dir="${3:-}" areas="${4:-}"
  reg_check "$s"; [ -d "$dir" ] || die "usage: almash job <slug> <name> <dir> [areas]"
  if [ "$name" = mail-address ]; then [[ "$areas" =~ ^[A-Za-z0-9+/=]{300,400}$ ]] || die "mail-address needs the sealed value"
  elif [ "$name" = test-people ]; then [[ "$areas" =~ ^[0-9a-f]{64}(,[0-9a-f]{64}){2}$ ]] || die "test-people needs the SHA-256 of three sign-in links"
  elif [ "$name" = answers-record ]; then [[ "$areas" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ (chatgpt|gemini|claude)(\ [a-z]+=(-|[0-9]{1,2}(,[0-9]{1,2}){0,9}))+$ ]] || die "answers-record needs the day, who was asked and each business, such as 2027-01-04 chatgpt ajar=3,7 boook=-"
  else [[ "$areas" =~ ^(all|([A-Z]{2}(,[A-Z]{2})*)?)$ ]] || die "areas are province codes, such as ON,QC, or all"; fi
  dir=$(readlink -f "$dir")
  # Long data jobs take turns here, on the server: each waits up to 3 hours for the one before it, and none is dropped.
  # Short checks and restarts run beside them (a restart takes the site's own deploy lock).
  case "$name" in
    app-stats | app-restart | *-check | test-people* | hub-link | answers-record | owner-link | seal-key | mail-address | mail-in-key | mail-in-test | tests-close | ses-test | ai-test | invites-* | link-key) ;;
    *) install -d -m 700 "$STATE"; exec 6> "$STATE/long-job.lock"
       flock -n 6 || { echo "waiting for the long job before this one"; flock -w 10800 6 || die "the job before this one ran for more than 3 hours"; } ;;
  esac
  local imp='node --experimental-strip-types --no-warnings scripts/seo/import.mjs'
  local ol='https://openlibrary.org/data'
  # Ajar's rental shops: the scripts import the kit's supply modules, which ship beside them (infra/jobs/ajar/kit-supply)
  local shops="export AREAS='$areas'; echo '{\"type\":\"module\"}' > package.json; npm i --no-save --no-audit --no-fund postgres@3 hyparquet@1.35.3 >/dev/null; sed -i 's#@almash/kit/src/supply/#../../kit-supply/#' scripts/sourcing/*.ts scripts/sourcing/*.mjs"
  local run_ts='node --experimental-strip-types --no-warnings'
  local supply="echo '{\"type\":\"module\"}' > package.json; npm i --no-save --no-audit --no-fund postgres@3 hyparquet@1.35.3 >/dev/null; node --experimental-strip-types --no-warnings scripts/supply/run.mjs"
  case "$s:$name" in
    *:tick-check)
      # read only: the brand's tick state files and one live tick answer (the secret is read here and never printed)
      local sec p out
      sec=$(env_get "$(env_file "$s")" TICK_SECRET)
      echo "tick_secret_set: $([ -n "$sec" ] && echo yes || echo no)"
      for f in "$STATE/tick/$s".*; do [ -f "$f" ] && echo "state $(basename "$f"): $(head -c 300 "$f")"; done
      for p in /api/tick /api/jobs/tick; do
        out=$(docker exec caddy wget -q -T 55 -O - --post-data='' --header "Authorization: Bearer $sec" --header "x-tick-secret: $sec" "http://$s-web:3000$p" 2>&1 | head -c 600 || true)
        echo "answer $p: ${out:-none}"
      done ;;
    *:greeting-check)
      # REQ-132: opens the next holiday's greeting and takes it back; prints yes or no
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node greeting-check.mjs" ;;
    *:storage-check)
      # writes, reads and removes one test file through the site's own storage, from inside its web container; prints yes or no
      # and what the server role may do in the storage's own tables, the usual reason for a no
      pg_super "$(reg_get "$s" db)" -At <<<"select 'server role: passes row security ' || r.rolbypassrls || ', may write ' || c.relname || ' ' || has_table_privilege('service_role', c.oid, 'insert, update, delete')
          || ', row security ' || c.relrowsecurity || ', policies for it ' || (select count(*) from pg_policy p where p.polrelid = c.oid and r.oid = any (p.polroles))
        from pg_class c, pg_roles r where c.relnamespace = to_regnamespace('storage') and c.relname in ('buckets', 'objects') and r.rolname = 'service_role' order by c.relname"
      docker exec -i "$s-web-$(web_color "$s")" node --input-type=module - < "$dir/storage-check.mjs" ;;
    *:app-restart)
      # the same version starts beside the old one with the server's current settings, then takes over; a failure keeps the old
      [ "$s" != hub ] && [ -f "$STATE/web-$s.tag" ] || die "app-restart: $s is not a running site"
      ( deploy_lock "$s"; web_start "$s" "$(cat "$STATE/web-$s.tag")" ) || die "app-restart: $s did not start again; the old one keeps serving"
      echo "$s: restarted" ;;
    *:mail-in-key)
      # REQ-142: the secret the site shares with its mail worker; made by the email-routing workflow, never printed. The site reads it at start
      grep -qxE '[0-9a-f]{64}' "$dir/mail-in.key" || die "mail-in-key: no key came with the job"
      env_set "$(env_file "$s")" MAIL_IN_SECRET "$(cat "$dir/mail-in.key")"; rm -f "$dir/mail-in.key"
      [ -f "$STATE/web-$s.tag" ] || die "mail-in-key: $s is not a running site"
      ( deploy_lock "$s"; web_start "$s" "$(cat "$STATE/web-$s.tag")" ) || die "mail-in-key: $s did not start again; the old one keeps serving"
      echo "$s: takes its emails" ;;
    *:errors-check)
      # read only and fit for a public log: errors, waiting customers and quiet jobs of 7 days (values and names are taken out)
      pg_super "$(reg_get "$s" db)" < "$dir/errors-check.sql" ;;
    ajar:price-check)
      # read only: shop items whose day price does not fit their weekend and week price, and the price words of those pages
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node price-check.mjs" ;;
    *:tests-close)
      # closes our own team's test chats, test leads and their To dos, nothing else; counts only
      pg_super "$(reg_get "$s" db)" < "$dir/tests-close.sql" ;;
    *:test-pay-check)
      # read only, counts only: rows made by the test card, and how mail left the site
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node test-pay-check.mjs" ;;
    *:app-stats)
      # read only: why is a site slow or unhealthy? Its containers, the machine, and 15 minutes of requests. Counts only: no
      # address, no query and no log line of the app is printed (the workflow's log is public)
      local c dom keys; dom=$(reg_get "$s" domain); [ "$s" != hub ] || dom="hub.$dom"
      for c in $(docker ps -a --format '{{.Names}}' | grep -E "^$s-" | sort); do
        echo "$c: $(docker inspect -f 'state {{.State.Status}}{{if .State.Health}} health {{.State.Health.Status}} failing {{.State.Health.FailingStreak}}{{end}} restarts {{.RestartCount}} oom {{.State.OOMKilled}} started {{.State.StartedAt}}' "$c")"
      done
      docker stats --no-stream --format '{{.Name}} cpu {{.CPUPerc}} memory {{.MemUsage}} pids {{.PIDs}}' | sort
      # a container at its processor limit is stopped for a moment again and again: the whole site waits then, its health check too
      echo "held back at its processor limit: $(docker exec "$s-web-$(web_color "$s")" cat /sys/fs/cgroup/cpu.stat 2>/dev/null | awk '$1 == "nr_periods" {n = $2} $1 == "nr_throttled" {t = $2} $1 == "throttled_usec" {u = $2} END {if (n) printf "%d%% of the time since its start, %d seconds together", 100 * t / n, u / 1000000; else print "unknown"}')"
      echo "ended for lack of memory:$(web_memory_ends "$s-web-$(web_color "$s")")"
      # the names of outside services this site has a key for; a missing key is an owner step (docs/handoff/OWNER_STEPS.md)
      if keys=$(docker exec "$s-web-$(web_color "$s")" printenv 2>/dev/null); then
        echo "keys set: $(grep -oE '^(QUO_API_KEY|AI_API_KEY|CLOUDFLARE_ACCOUNT_ID|TURNSTILE_SECRET|AIRWALLEX_API_KEY|AWS_SES_ACCESS_KEY_ID|TWILIO_ACCOUNT_SID|TELNYX_API_KEY|FCM_SERVICE_ACCOUNT|GOOGLE_CLIENT_ID|GOOGLE_OAUTH_CLIENT_ID|SANMAR_API_ID)=.' <<<"$keys" | cut -d= -f1 | sort | tr '\n' ' ' || true)"
      else echo "keys set: unknown, the web container does not answer"; fi
      # how many staff bug reports wait: counts by state and nothing a person wrote (a site without the table says so)
      echo "bug reports: $(bug_counts "$s")"
      if [ "$s" != hub ]; then echo "uploaded files: $(file_counts "$s")"; echo "card records by processor: $(processor_counts "$s")"; fi
      echo "card payments: $(payment_counts "$s")"
      echo "machine: $(nproc) processors, load $(cut -d' ' -f1-3 /proc/loadavg), $(free -m | awk 'NR==2 {print $7 " MB free of " $2}')"
      docker logs --since 15m caddy 2>&1 | app_requests "$dom"
      echo "the log of visits starts at $(docker logs -t caddy 2>&1 | head -n 1 | cut -c1-16)Z"
      docker logs -t --since 6h caddy 2>&1 | app_bad_minutes "$dom"
      docker logs --since 30h postgres 2>&1 | db_slow_minutes
      echo "what the site was doing when it was near its limit or the repair program was called:"; tail -n 120 "$STATE/standstill-$s.log" 2>/dev/null || echo "  not called since this is kept" ;;
    hub:hub-check)
      # read only: which businesses are connected to the hub, and how its reads of each are going (no secret is printed)
      hub_link check "$dir" ;;
    hub:hub-link)
      # makes the missing keys between the hub and each business (lib/hub-link.sh) and restarts the sites that got one; safe to run again
      hub_link link "$dir" ;;
    hub:answers-record)
      # REQ-153: which of the ten fixed questions named each business this week, for the hub's Growth page
      job_run_node "$s" "$dir" "export ANSWERS='$areas'; npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node answers-record.mjs" ;;
    hub:live-map-tiles)
      # REQ-112: builds the live map's two street files now (lib/tiles.sh); the first build, or a rebuild asked for by hand
      map_tiles first "$dir" ;;
    hub:live-map-refresh)
      # REQ-112: almash-map-tiles.timer: refreshes files that exist and are old; never makes the first ones
      map_tiles refresh "$dir" ;;
    hub:owner-link)
      # emails the hub owner a one-time set-password link (creates the owner first when no staff exist); prints no secret
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node owner-link.mjs info@almash.ca 'Almash owner' https://hub.almash.ca" ;;
    ajar:world)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp world --dir packages/kit/data/world-places" ;;
    ajar:openlibrary)
      job_run_node "$s" "$dir" "apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates >/dev/null
        npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
        for f in works authors ratings; do curl -fsSL -o ol_\$f.txt.gz $ol/ol_dump_\${f}_latest.txt.gz; done
        $imp openlibrary --works ol_works.txt.gz --authors ol_authors.txt.gz --ratings ol_ratings.txt.gz --min-ratings 5 --limit 200000" ;;
    ajar:wikidata)
      # every class in data/seo/wikidata-classes.tsv (Ajar repo), no row cap; add a class by a PR to that file
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp wikidata --all data/seo/wikidata-classes.tsv" ;;
    ajar:wikidata-resolve)
      # labels in data/seo/wikidata-labels.tsv are resolved on Wikidata; the log lists CONFIRMED and NOT FOUND per label
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp wikidata-resolve --labels data/seo/wikidata-labels.tsv" ;;
    ajar:shopify)
      # the rentable item types from the Shopify taxonomy file shipped with the job; safe to run again
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp shopify --file data/seo/shopify-rentable.tsv.gz" ;;
    boook:addresses)
      job_run_node "$s" "$dir" "sh scripts/addresses/run.sh '${areas:-ON}'" ;;
    cleanguys:addresses)
      job_run_node "$s" "$dir" "sh scripts/addresses/run.sh" ;;
    boook:partner-urls)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node scripts/set-partner-urls.mjs" ;;
    ajar:wikidata-types)
      # the root classes in data/seo/wikidata-roots.tsv are resolved on Wikidata; the log lists CONFIRMED and NOT FOUND per class and the type count per class
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp wikidata-types --roots data/seo/wikidata-roots.tsv --min-sitelinks 1" ;;
    ajar:rank)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp rank" ;;
    ajar:sourcing-overture)
      # REQ-105, REQ-031: rental businesses of every province from the newest Overture Maps release; a province whose release is in
      # already is skipped; no email leaves; prints counts only; safe to run again
      job_run_node "$s" "$dir" "$shops; $run_ts scripts/sourcing/overture.mjs" ;;
    ajar:sourcing-again)
      # REQ-124: the same with the release that is in already, after a change of what the import takes (scripts/sourcing/pick.ts)
      job_run_node "$s" "$dir" "$shops; FORCE=1 $run_ts scripts/sourcing/overture.mjs" ;;
    ajar:sourcing-items)
      # REQ-031: what those shops rent, from their own websites (robots.txt obeyed); bounded, goes on where it stopped; counts only
      job_run_node "$s" "$dir" "$shops; MAX_MINUTES=50 HOSTS=48 PAGES=50 $run_ts scripts/sourcing/items.mjs" ;;
    ajar:sourcing-refresh)
      # REQ-105, REQ-031: both by themselves (almash-sourcing.timer, once a week). The database knows which release is in and which
      # website was read when. The files come from the installed copy, so they are copied first. Off switches: Ajar's Admin
      # settings sourcing_on and sourcing_items_on.
      local work out rc step
      for step in 'overture.mjs' 'items.mjs'; do
        rc=0; work=$(mktemp -d); mkdir -p "$work/scripts"; cp -R "$dir/scripts/sourcing" "$work/scripts/"; cp -R "$dir/kit-supply" "$work/"
        out=$(job_run_node "$s" "$work" "$shops; MAX_MINUTES=100 HOSTS=16 PAGES=50 $run_ts scripts/sourcing/$step") || rc=$?
        rm -rf "$work"; out=$(tail -n 1 <<<"$out")
        if [ "$rc" != 0 ] || ! jq -e 'type == "object"' <<<"$out" > /dev/null 2>&1; then
          job_run sourcing-refresh "$s" failed '{}'
          echo "$out" # counts only: which area was refused, and why
          alert "sourcing-$s" fault "the import of rental shops for $s failed at $step: nothing is lost, it tries again next week"
          die "sourcing-refresh failed at $step"
        fi
        job_run sourcing-refresh "$s" ok "$out"
        echo "$out"
      done
      alert "sourcing-$s" clear "recovered: the import of rental shops for $s" ;;
    boook:supply-gta | boook:supply-on | boook:supply-ca | boook:supply-sites | boook:supply-counts)
      # REQ-119: local businesses of Boook from the newest Overture Maps release (the Toronto area, Ontario, Canada), or their own
      # websites; no email leaves; prints counts only; safe to run again. Off switch: Boook's Admin setting supply_on.
      # by hand, 40 minutes of websites at a time: the runs of other jobs wait in the same queue (the weekly timer reads for 150)
      job_run_node "$s" "$dir" "export SITE_MINUTES=40; $supply ${name#supply-}" ;;
    boook:supply-refresh)
      # REQ-119: the same by itself (almash-supply.timer, once a week): the provinces already on the site when Overture has a new
      # release, then the websites that are due.
      monthly_import "$s" supply-refresh supply "$dir" "$supply refresh" "the weekly import of local businesses for $s" "scripts/supply packages/kit/src/supply" ;;
    ajar:page-counts)
      # read only: how many pages the grammar can answer, by family (the kit's counts module is copied beside the job as @almash/kit)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; mkdir -p kitcopy && cp -r packages/kit/src kitcopy/ && echo '{\"type\":\"module\"}' > kitcopy/package.json; sed 's#@almash/kit/src/seo/counts.ts#../../kitcopy/src/seo/counts.ts#' scripts/seo/page-counts.mjs > scripts/seo/page-counts.run.mjs; node --experimental-strip-types --no-warnings scripts/seo/page-counts.run.mjs" ;;
    ajar:taxonomy-licence)
      # read only: prints the first lines of Google's taxonomy file and every licence line on its help page, so a person decides
      job_run_node "$s" "$dir" "apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates >/dev/null
        curl -fsSL -o taxonomy.txt https://www.google.com/basepages/producttype/taxonomy-with-ids.en-US.txt
        echo '--- file header'; head -n 5 taxonomy.txt; echo '--- lines:' \$(wc -l < taxonomy.txt)
        for u in https://support.google.com/merchants/answer/6324436 https://www.google.com/basepages/producttype/taxonomy.en-US.txt; do
          echo \"--- \$u\"; curl -fsSL \$u | sed 's/<[^>]*>/ /g' | grep -iE 'licen[cs]e|creative commons|CC BY|terms of use|permission|copyright' | head -n 12 || true
        done" ;;
    ajar:taxonomy)
      job_run_node "$s" "$dir" "apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates >/dev/null
        npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
        curl -fsSL -o taxonomy.txt https://www.google.com/basepages/producttype/taxonomy-with-ids.en-US.txt
        $imp taxonomy --file taxonomy.txt --map data/seo/taxonomy-map.tsv" ;;
    zillions:health-check)
      # read only: the server's own health report (every fault and ok line), to see why server-health cannot read it
      cmd_health --no-alert 2>&1 | tail -60 || true ;;
    zillions:ses-test)
      # one live SES send from hello@zillions.ink to info@almash.ca with the server's ses.env keys (REQ-093); prints the SES answer only
      [ -f "$STATE/ses.env" ] || die "no $STATE/ses.env (run the ses-env workflow)"
      docker run --rm --env-file "$STATE/ses.env" -v "$dir:/job" -w /job node:22-bookworm-slim node ses-test.mjs hello@zillions.ink info@almash.ca ;;
    boook:ses-test|ajar:ses-test)
      # the same from the address that writes to local businesses (REQ-119)
      [ -f "$STATE/ses.env" ] || die "no $STATE/ses.env (run the ses-env workflow)"
      docker run --rm --env-file "$STATE/ses.env" -v "$dir:/job" -w /job node:22-bookworm-slim node ses-test.mjs "hello@listings.$(reg_get "$s" domain)" info@almash.ca ;;
    *:mail-in-test)
      # REQ-142: our own team writes to the brand's desk like a customer; errors-check shows when and how it was answered
      [ -f "$STATE/ses.env" ] || die "no $STATE/ses.env (run the ses-env workflow)"
      docker run --rm --env-file "$STATE/ses.env" -v "$dir:/job" -w /job node:22-bookworm-slim node ses-test.mjs info@almash.ca "hello@$(reg_get "$s" domain)" 'How does it work?' 'Hello, this is a test by our own team. How does it work, and what does it cost to ask you for a price?' ;;
    *:seal-key)
      # the public half of a key kept on the server: a value sealed with it can pass through a public log
      [ -s "$STATE/seal.key" ] || (umask 077; openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$STATE/seal.key" 2>/dev/null)
      openssl pkey -in "$STATE/seal.key" -pubout ;;
    *:mail-address)
      # our mailing address, for invitations, email footers and the site (REQ-118, REQ-119, REQ-130): sealed on the way in, stored
      # as a setting, never printed. The script knows which setting each brand keeps it in and refuses the others
      [ -s "$STATE/seal.key" ] || die "run seal-key first"
      (umask 077; base64 -d <<<"$areas" | openssl pkeyutl -decrypt -inkey "$STATE/seal.key" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 > "$dir/value") || die "the sealed value does not open"
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node mail-address.mjs $s" ;;
    boook:link-key)
      # REQ-119: the key that signs unsubscribe links, made on the server when it is missing and never printed; the site reads it at
      # its next deploy or restart
      cmd_secret new "$s/LINK_SIGNING_KEY" ;;
    boook:invites-check|boook:invites-hold|boook:invites-go)
      # REQ-119: the invitations to local businesses: counts, pause, or on again
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node scripts/invites.mjs ${name#invites-}" ;;
    ajar:invites-compare)
      # REQ-105: who is on Ajar's list and on Boook's (lib/invites-compare.sh; almash-invites-compare.timer, every morning)
      invites_compare ;;
    ajar:invites-check|ajar:invites-hold|ajar:invites-go|ajar:invites-test)
      # REQ-105: the invitations to imported shops: counts, pause, on, or the exact email to our own inbox
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node scripts/invites/invites.mjs ${name#invites-} info@almash.ca" ;;
    zillions:ai-test)
      # one live call to the paid AI API with the server's ai.env (REQ-086); prints status, model, tokens and the first words
      [ -f "$STATE/ai.env" ] || die "no $STATE/ai.env (run the ai-env workflow)"
      docker run --rm --env-file "$STATE/ai.env" -v "$dir:/job" -w /job node:22-bookworm-slim node ai-test.mjs ;;
    almash:notes-check|cleanguys:notes-check|zillions:notes-check|ajar:notes-check|boook:notes-check)
      # read only: the notes table, its post count, and the last run of every tick job (is the tick called every minute?)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node notes-check.mjs" ;;
    cleanguys:test-people|cleanguys:test-people-off)
      # made-up people with one-use sign-in links, to look at the signed-in pages of the live site; -off removes them
      job_run_node "$s" "$dir" "export HASHES='$areas'; npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node test-people.mjs" ;;
    cleanguys:outbox-check|zillions:outbox-check|ajar:outbox-check|boook:outbox-check|tokenrocket:outbox-check)
      # read only: outbox rows by status and age, before the tick is switched on
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; node outbox-check.mjs" ;;
    *) die "no job '$name' for $s (allowlist: infra/lib/jobs.sh)" ;;
  esac
}
