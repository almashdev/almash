#!/usr/bin/env bash
# The Actions logs of these repositories are public (REQ-077).
# 1. No workflow reads the server's address or host key from a variable: only a secret is masked in a log.
# 2. The app-stats job prints counts: no visitor address, no query, no full path.
set -euo pipefail
cd "$(dirname "$0")/../.."
if grep -nE 'vars\.(DEPLOY|SERVER)_(HOST|KNOWN_HOSTS)' .github/workflows/*.yml; then echo "FAIL: the server address must come from a secret"; exit 1; fi
# shellcheck disable=SC1090
source <(sed -n '/^app_requests()/,/^}/p' infra/lib/crawl.sh)
line() { printf '2026/12/24 01:01:01.1\tINFO\thttp.log.access.log0\thandled request\t{"request":{"host":"%s","uri":"%s","client_ip":"192.0.2.7","headers":{"User-Agent":["%s"]}},"duration":%s,"status":%s}\n' "$@"; }
out=$( { line shop.example.test '/boats/one?q=guest' Mozilla 2.5 200; line SHOP.example.test /stays/x Googlebot 0.1 502; line shop.example.test /jane.doe@example.test Mozilla 0.1 200; line shop.example.test /15555550100 Mozilla 0.1 429; line other.example.test / x 1 200; echo junk; } | app_requests shop.example.test)
grep -q '^last 15 minutes: 4 requests, 1 failed, 1 turned away, slowest 2500 ms' <<<"$out" || { echo "FAIL: counts"; echo "$out"; exit 1; }
grep -q '^  from 1 visitors; the busiest made 4, the ten busiest 4$' <<<"$out" || { echo "FAIL: visitors"; echo "$out"; exit 1; }
if grep -qE '192\.0\.2\.7|guest|one|jane|1555' <<<"$out"; then echo "FAIL: a personal part is printed"; exit 1; fi
[ "$(app_requests shop.example.test < /dev/null | head -n 1)" = "last 15 minutes: 0 requests, 0 failed, 0 turned away, slowest 0 ms, middle 0 ms" ] || { echo "FAIL: no requests"; exit 1; }
echo "public-logs: ok"

# which crawlers came, per day (REQ-155): the site and its www, by the name they give; no path, no address
source <(sed -n '/^crawler_days()/,/^}/p' infra/lib/crawl.sh)
day() { printf '2027-01-0%s%s %s\n' "$1" T10:00:00.1Z "$(line "$2" "$3" "$4" 0.1 "$5")"; }
out=$( { day 1 shop.example.test /a Googlebot/2.1 200; day 1 www.shop.example.test /robots.txt Googlebot/2.1 301; day 2 shop.example.test /sitemaps/x-1.xml BraveSearchBot/1.0 403; day 2 shop.example.test /q Mozilla 200; day 2 other.example.test / bingbot 200; echo junk; } | crawler_days shop.example.test)
want='  brave 2027-01-02: 1 requests, 1 of them sitemaps or robots.txt, answers 4xx 1
  google 2027-01-01: 2 requests, 1 of them sitemaps or robots.txt, answers 2xx 1, 3xx 1, www 1'
[ "$out" = "$want" ] || { echo "FAIL: crawler days"; echo "$out"; exit 1; }
