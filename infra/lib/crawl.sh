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

# crawler_days <domain>: which search engines and AI assistants asked this site (and its www) for pages, per day, from docker log
# lines with their time on stdin: the whole log that is kept (job app-stats, REQ-155). Names a crawler gives itself: not checked.
crawler_days() {
  jq -R -c --arg dom "$1" '
    try (capture("^(?<d>[0-9]{4}-[0-9]{2}-[0-9]{2})T.*handled request\\s+(?<j>\\{.*\\})\\s*$") | .d as $d | (.j | fromjson)
      | ((.request.host // "") | ascii_downcase) as $h | select($h == $dom or $h == "www." + $dom)
      | ((.request.headers["User-Agent"] // [""])[0]) as $ua
      | {d: $d, www: ($h != $dom), s: ((.status // 0) / 100 | floor), file: ((.request.uri // "") | test("^/(robots\\.txt|[a-z/-]*sitemap)")),
         b: (if ($ua | test("googlebot|google-inspection"; "i")) then "google" elif ($ua | test("bingbot|bingpreview"; "i")) then "bing" elif ($ua | test("brave"; "i")) then "brave"
             elif ($ua | test("gptbot|oai-search|chatgpt"; "i")) then "chatgpt" elif ($ua | test("claude|anthropic"; "i")) then "claude" elif ($ua | test("perplexity"; "i")) then "perplexity"
             elif ($ua | test("applebot"; "i")) then "apple" elif ($ua | test("yandex"; "i")) then "yandex" elif ($ua | test("duckduck"; "i")) then "duckduckgo" else empty end)}) catch empty' |
    jq -s -r 'group_by([.b, .d])[] | "  \(.[0].b) \(.[0].d): \(length) requests, \(map(select(.file)) | length) of them sitemaps or robots.txt, answers \(group_by(.s) | map("\(.[0].s)xx \(length)") | join(", "))\(if any(.[]; .www) then ", www " + (map(select(.www)) | length | tostring) else "" end)"'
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
