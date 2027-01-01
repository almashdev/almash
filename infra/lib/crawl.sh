# shellcheck shell=bash
# almash crawl: what Google and Bing met on each business's site, from Caddy's access log (REQ-785, ported from CarmaCars
# 6020; kit sql/crawl-watch.sql.tmpl). The heal agent (heal.sh) calls this every minute. Caddy sees every request that
# Cloudflare did not answer from its cache, whatever the app behind it is, so this needs no code in the apps. Only
# crawlers whose address passes reverse and forward DNS (googlebot.com, google.com, search.msn.com) are counted.
# Sourced by bin/almash.

CRAWL_LOG_NAME="${ALMASH_CRAWL_LOG:-caddy}"
CRAWL_SLOW_MS=5000

# The crawler lines of the last 3 whole minutes, once per run (docker logs -t prefixes each line with its UTC time).
crawl_collect() {
  local since; since=$(date -u -d '3 minutes ago' +%Y-%m-%dT%H:%M:00Z)
  docker logs -t --since "$since" "$CRAWL_LOG_NAME" 2>&1 | grep -iE 'googlebot|google-inspectiontool|bingbot' || true
}

# app_requests <domain>: what a site was asked, from Caddy's log lines on stdin, as counts (job app-stats). Paths are cut to
# their first part; one that is not a plain word (it could be a name, a number or a token) is counted as "(other)".
# Of the visitors themselves it says only how many there were and what share the busiest made.
app_requests() {
  jq -R -c --arg dom "$1" '
    try (capture("handled request\\s+(?<j>\\{.*\\})\\s*$") | (.j | fromjson)
      | select(((.request.host // "") | ascii_downcase) == $dom)
      | ((.request.headers["User-Agent"] // [""])[0]) as $ua
      | { v: (.request.client_ip // .request.remote_ip // ""),
          a: (if ($ua | test("googlebot|google-inspection"; "i")) then "google" elif ($ua | test("bingbot"; "i")) then "bing"
              elif ($ua | test("bot|crawl|spider|gpt|claude|perplexity|bytes|ahrefs|semrush"; "i")) then "other-bot"
              elif ($ua | test("mozilla"; "i")) then "browser" else "program" end),
          s: (.status // 0), ms: ((.duration // 0) * 1000 | round),
          p: (((.request.uri // "/") | split("?")[0] | split("/")[1] // "") as $f
              | if $f == "" or ($f | test("^[a-z][a-z-]{0,20}$")) then "/" + $f else "/(other)" end) }) catch empty' |
    jq -s -r '
      def line: "\(length) requests, \(map(select(.s >= 500)) | length) failed, \(map(select(.s == 429)) | length) turned away, slowest \(map(.ms) | max // 0) ms, middle \(map(.ms) | sort | .[length / 2 | floor] // 0) ms";
      "last 15 minutes: \(line)",
      (group_by(.v) | map(length) | sort | reverse | "  from \(length) visitors; the busiest made \(.[0] // 0), the ten busiest \(.[0:10] | add // 0)"),
      (group_by(.a)[] | "  by \(.[0].a): \(line)"),
      (group_by(.p) | sort_by(-(map(.ms) | add)) | .[0:12][] | "  \(.[0].p): \(line)")'
}

# app_bad_minutes <domain>: the minutes in which somebody waited 5 seconds or got no answer, from `docker logs -t` on stdin, as
# counts: how much was asked, by how many, what was asked most and what was slow. A site that stood still is read here. The same
# privacy as app_requests: first parts of paths, no address, no name.
app_bad_minutes() {
  jq -R -c --arg dom "$1" '
    try (capture("^(?<t>[0-9-]{10}T[0-9]{2}:[0-9]{2}):[0-9.]+Z .*handled request\\s+(?<j>\\{.*\\})\\s*$") | .t as $t | (.j | fromjson)
      | select(((.request.host // "") | ascii_downcase) == $dom)
      | ((.request.headers["User-Agent"] // [""])[0]) as $ua
      | { t: $t, v: (.request.client_ip // .request.remote_ip // ""), b: ($ua | test("bot|crawl|spider|gpt|claude|perplexity|bytes|ahrefs|semrush"; "i")),
          s: (.status // 0), ms: ((.duration // 0) * 1000 | round),
          p: (((.request.uri // "/") | split("?")[0] | split("/")[1] // "") as $f
              | if $f == "" or ($f | test("^[a-z][a-z-]{0,20}$")) then "/" + $f else "/(other)" end) }) catch empty' |
    jq -s -r '
      def top: group_by(.p) | sort_by(-length) | .[0:4] | map("\(.[0].p) \(length)") | join(", ");
      def slow: map(select(.ms >= 5000 or .s >= 500));
      group_by(.t) | map(select((slow | length) > 0)) | .[-45:]
      | if length == 0 then "bad minutes: none in this log" else "bad minutes (somebody waited 5 seconds or got no answer):" end,
        (.[] | "  \(.[0].t[11:]) \(length) asked by \(map(.v) | unique | length), busiest \(group_by(.v) | map(length) | max), bots \(map(select(.b)) | length); slow or failed \(slow | length), slowest \(map(.ms) | max) ms; asked: \(top); slow: \(slow | top)")'
}

# db_slow_minutes: the minutes with questions to the database of over a second, from Postgres' own log on stdin. That log holds
# days, the visitor log about an hour. Per question only its name, how many and the longest: no value a person gave is printed.
db_slow_minutes() {
  awk '
    function keep() { if (name != "") { k = minute SUBSEP name; n[k]++; if (ms > top[k]) top[k] = ms; if (!(minute in all)) order[++m] = minute; all[minute]++; seen[minute] = seen[minute] (n[k] == 1 ? "\t" name : ""); name = "" } }
    function word(s, lead,   w) { if (!match(s, lead "[a-z_]+\\.[a-z_0-9]+")) return ""; w = substr(s, RSTART, RLENGTH); sub(/.* /, "", w); return w }
    /(LOG|ERROR):  / { keep() }
    /LOG:  duration: / { match($0, /20[0-9][0-9]-/); minute = substr($0, RSTART, 16); s = $0; sub(/.*duration: /, "", s); ms = s + 0; s = tolower(s)
      name = word(s, "select ([*] from )?"); if (name == "") name = word(s, "(from|into|update|refresh materialized view|analyze) "); if (name == "") name = "other"; next }
    /canceling statement|deadlock detected/ { match($0, /20[0-9][0-9]-/); minute = substr($0, RSTART, 16); ms = 0; name = ($0 ~ /lock/ ? "GAVE UP waiting for a lock" : "STOPPED at its time limit"); next }
    /DETAIL:  [Pp]arameters: [$]1 = / { if (name != "") { s = $0; sub(/.*arameters: [$]1 = ./, "", s); if (match(s, /^[a-z_]+[0-9]?/) && substr(s, RLENGTH + 1, 1) == "\047") name = name ":" substr(s, 1, RLENGTH) } keep() }
    END { keep(); if (!m) print "slow questions to the database: none"; else print "slow questions to the database (over a second), by the minute they ended, UTC:"
      for (i = (m > 90 ? m - 89 : 1); i <= m; i++) { c = split(substr(seen[order[i]], 2), q, "\t"); line = "  " order[i] " " all[order[i]] ":"
        for (j = 1; j <= c && j <= 7; j++) line = line " " q[j] " " n[order[i], q[j]] "x up to " int(top[order[i], q[j]] + 0.5) " ms" (j < c ? "," : ""); print line } }'
}

# crawl_events <domain>: the crawler requests of one site as one JSON object a line, from docker log lines on stdin
crawl_events() {
  jq -R -c --arg dom "$1" '
    try (
      capture("^(?<t>[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}):[0-9]{2}[.0-9]*Z .*handled request\\s+(?<j>\\{.*\\})\\s*$")
      | (.j | fromjson) as $j
      | select((($j.request.host // "") | ascii_downcase) == $dom)
      | (($j.request.headers["User-Agent"] // [""])[0]) as $ua
      | select($ua | test("Googlebot|Google-InspectionTool|bingbot"; "i"))
      | { m: (.t + ":00Z"), ip: ($j.request.client_ip // $j.request.remote_ip // ""),
          e: (if ($ua | test("bingbot"; "i")) then "bing" else "google" end),
          status: ($j.status // 0), ms: ((($j.duration // 0) * 1000) | round),
          path: (($j.request.uri // "/") | split("?")[0]) }
    ) catch empty'
}

# crawl_ip_ok <ip>: 0 when the address is a verified crawler (reverse name under a crawler domain, and that name resolves back)
crawl_ip_ok() {
  local ip="$1" cache="$STATE/crawler-ips" hit name
  [[ "$ip" =~ ^[0-9a-fA-F.:]{3,45}$ ]] || return 1
  hit=$(awk -F'\t' -v ip="$ip" -v now="$(date +%s)" '$1 == ip && $3 > now {print $2}' "$cache" 2>/dev/null | tail -n 1)
  if [ -n "$hit" ]; then [ "$hit" = yes ]; return; fi
  name=$(timeout 3 getent hosts "$ip" 2>/dev/null | awk 'NR == 1 {print tolower($2)}')
  hit=no
  if [[ "$name" =~ \.(googlebot\.com|google\.com|search\.msn\.com)$ ]] && timeout 3 getent ahosts "$name" 2>/dev/null | awk '{print $1}' | grep -qxF "$ip"; then hit=yes; fi
  mkdir -p "$STATE"
  printf '%s\t%s\t%s\n' "$ip" "$hit" "$(( $(date +%s) + 86400 ))" >> "$cache"
  # the cache is small: addresses seen in the last day
  if [ "$(wc -l < "$cache")" -gt 2000 ]; then awk -F'\t' -v now="$(date +%s)" '$3 > now' "$cache" > "$cache.tmp" && mv "$cache.tmp" "$cache"; fi
  [ "$hit" = yes ]
}

# crawl_minutes <events-file>: the events of verified crawlers as the minutes app.heal_agent_crawl takes, a JSON array
crawl_minutes() {
  local ev="$1" ok="[]" ip
  while IFS= read -r ip; do
    if [ -n "$ip" ] && crawl_ip_ok "$ip"; then ok=$(jq -c --arg i "$ip" '. + [$i]' <<<"$ok"); fi
  done < <(jq -r '.ip' "$ev" | sort -u)
  jq -s -c --argjson ok "$ok" --argjson slow "$CRAWL_SLOW_MS" '
    map(select(.ip as $i | $ok | index($i)))
    | group_by([.m, .e])
    | map({ m: .[0].m, e: .[0].e, hits: length,
            e5xx: (map(select(.status >= 500)) | length),
            down: (map(select(.status == 502 or .status == 503 or .status == 504)) | length),
            app: (map(select(.status >= 500 and .status != 502 and .status != 503 and .status != 504)) | length),
            slow: (map(select(.ms >= $slow)) | length),
            ms_sum: (map(.ms) | add), ms_max: (map(.ms) | max),
            paths: (map(select(.status >= 500)
                        | { p: ((.path | gsub("[^A-Za-z0-9/._~%-]"; "_") | .[0:200]) | if . == "" then "/" else . end), s: .status })
                    | group_by([.p, .s]) | map([.[0].p, .[0].s, length]) | sort_by(-.[2]) | .[0:10]) })' "$ev"
}
