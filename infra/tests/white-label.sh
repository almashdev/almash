#!/usr/bin/env bash
# White label end to end (REQ-114): the real Caddyfile, the real almash-hosts and the real deploy functions with two made-up businesses,
# in a network of its own (ports 80 and 443, names in its own /etc/hosts, Caddy's own test certificates instead of Let's Encrypt).
#   sudo CADDY=/path/to/caddy bash infra/tests/white-label.sh      (the caddy version of compose/edge)
# Starts with the server as it was before: a Caddyfile that asks one business, whose site file owns the `https://` block.
# shellcheck disable=SC2317,SC2329
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
CADDY=$(readlink -f "${CADDY:-$(command -v caddy)}")
[ -n "${IN_NS:-}" ] || exec env IN_NS=1 CADDY="$CADDY" unshare -mn --propagation private bash "tests/$(basename "$0")"

A=$(mktemp -d); STATE="$A/state"; SHARE="$A/share"; PIDS=(); FAIL=0
export A STATE SHARE
declare -A PID=()
finish() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$A"; }
trap finish EXIT
ok() { echo "ok    $1"; }
bad() { echo "FAIL  $1${2:+: $2}"; FAIL=1; }
is() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "got '$2', want '$3'"; fi; }

ip link set lo up 2>/dev/null ||
  python3 -c 'import fcntl, socket, struct; fcntl.ioctl(socket.socket(), 0x8914, struct.pack("16sh14x", b"lo", 0x41))'
mkdir -p "$A"/{state,caddy/sites,caddy/certs/two.test,share/caddy,bin,home}
printf '127.0.0.1 localhost\n127.0.0.2 one-web\n127.0.0.3 two-web\n127.0.0.4 almash-hosts\n' > "$A/hosts"
mount --bind "$A/hosts" /etc/hosts
[ -d /etc/caddy ] || { mkdir /etc/caddy; MADE=1; }
mount --bind "$A/caddy" /etc/caddy
[ -z "${MADE:-}" ] || trap 'finish; umount /etc/caddy && rmdir /etc/caddy' EXIT
printf 'hub hub hub 0 1 - hub hub.test\none o o 1 1 - biz one.test\ntwo t t 2 1 - biz two.test\n' > "$SHARE/businesses.conf"

# the business apps: they claim the hosts of a file and say which host and visitor headers reached them
cat > "$A/app.mjs" <<'JS'
import { createServer } from 'node:http'; import { readFileSync } from 'node:fs';
const [slug, ip, file] = process.argv.slice(2);
createServer((q, r) => { const u = new URL(q.url, 'http://x');
  if (u.pathname === '/internal/tls-allowed') { const yes = readFileSync(file, 'utf8').split(/\s+/).includes(u.searchParams.get('domain')); r.writeHead(yes ? 200 : 404); return r.end(yes ? 'ok' : 'no'); }
  r.end(`${slug} ${q.headers['x-forwarded-host']} ${q.headers['x-almash-slug'] ?? '-'} ${u.pathname}`); }).listen(3000, ip);
JS
app() { node "$A/app.mjs" "$1" "$2" "$A/$1.claims" & PID[$1]=$!; PIDS+=($!); }
echo "shop.example.test both.example.test" > "$A/one.claims"
echo "clean.example.test both.example.test free.two.test" > "$A/two.claims"
app one 127.0.0.2; app two 127.0.0.3
REGISTRY="$SHARE/businesses.conf" node -e "process.argv[1] = '$PWD/hosts/server.mjs'; const l = (await import('node:net')).Server.prototype, o = l.listen; l.listen = function (p) { return o.call(this, p, '127.0.0.4'); }; await import('file://$PWD/hosts/server.mjs')" --input-type=module > "$A/hosts.log" 2>&1 & PIDS+=($!)

# docker, as the deploy functions use it: the container is this network, its /etc/caddy is $A/caddy
cat > "$A/bin/docker" <<'SH'
#!/usr/bin/env bash
case "$1 $2" in "exec caddy") shift 2; exec "$@" ;; "inspect -f") echo true ;; *) echo "docker $*" >&2; exit 1 ;; esac
SH
chmod +x "$A/bin/docker"; ln -s "$CADDY" "$A/bin/caddy"
export PATH="$A/bin:$PATH" HOME="$A/home" CF_RANGES="203.0.113.0/24" ACME_EMAIL=ops@example.test
say() { echo "      $*" >&2; }; die() { say "$*"; exit 1; }; work_dir() { mktemp -d "$A/$1.XXXX"; }
compose_dir() { echo "$A"; }; reg_domains() { echo two.test; }; reg_has_service() { return 1; }; site_domain() { echo "$1.test"; }
export CLEANUP_DIRS=()
# shellcheck source=../lib/tls.sh
. lib/tls.sh
# shellcheck source=../lib/deploy.sh
. lib/deploy.sh

# Caddy's own certificates for the test; nothing else of the file changes
sed 's/^\temail .*/\tlocal_certs\n\tskip_install_trust/' caddy/Caddyfile > "$SHARE/caddy/Caddyfile"
openssl req -x509 -newkey rsa:2048 -nodes -days 90 -subj /CN=origin-test -addext 'subjectAltName=DNS:two.test,DNS:*.two.test' -keyout "$A/caddy/certs/two.test/key.pem" -out "$A/caddy/certs/two.test/cert.pem" 2>/dev/null

# ---- before: the global file asks business one, whose own site file has the catch-all
awk '/^# White label \(REQ-114\): the business/ {skip = 1} /^import sites/ {skip = 0} /^# Every other name/ {exit} !skip {print}' "$SHARE/caddy/Caddyfile" |
  sed 's#http://almash-hosts:3000/ask#http://one-web:3000/internal/tls-allowed#' > "$A/caddy/Caddyfile"
printf 'one.test {\n\timport almash_common\n\timport almash_app one-web:3000\n}\n# own domains\nhttps:// {\n\ttls {\n\t\ton_demand\n\t}\n\timport almash_common\n\timport almash_app one-web:3000\n}\n' > "$A/one.site"
printf 'two.test {\n\timport almash_common\n\timport almash_app two-web:3000\n}\n' > "$A/two.site"
printf '\n*.two.test {\n\timport almash_white_label\n}\n' | cat "$A/two.site" - > "$A/two-free.site"
site_render one "$A/caddy/sites/one.caddy" "$A/one.site"; site_render two "$A/caddy/sites/two.caddy" "$A/two.site"
grep -q '^https://' "$A/caddy/sites/one.caddy" && ok "an app keeps its catch-all while the server has none" || bad "the catch-all was dropped too early"
caddy run --config /etc/caddy/Caddyfile --adapter caddyfile > "$A/caddy.log" 2>&1 & PIDS+=($!)
for _ in $(seq 1 50); do wget -q -O /dev/null http://127.0.0.1:2019/config/ 2>/dev/null && break; sleep 0.2; done

get() { local h="$1" p="${2:-/}"; shift; [ $# = 0 ] || shift; curl --noproxy '*' -sk -m 8 --resolve "$h:443:127.0.0.1" "$@" "https://$h$p" 2>/dev/null || echo "no answer"; }
code() { local h="$1"; shift; curl --noproxy '*' -sk -m 8 -o /dev/null -w '%{http_code}' --resolve "$h:443:127.0.0.1" "$@" "https://$h/" 2>/dev/null || true; }
issuer() { echo | openssl s_client -connect 127.0.0.1:443 -servername "$1" 2>/dev/null | openssl x509 -noout -subject 2>/dev/null || true; }

is "before: one's customer domain" "$(get shop.example.test)" "one shop.example.test - /"
cp "$A/caddy/sites/two.caddy" "$A/two.before"; site_render two "$A/two.new" "$A/two-free.site"
caddy_install_site two "$A/two.new" 2>/dev/null && bad "a site that needs the new Caddyfile was taken by the old one" || ok "a site that needs the new Caddyfile is refused by the old one"
cmp -s "$A/two.before" "$A/caddy/sites/two.caddy" && ok "and the previous site file is kept" || bad "the previous site file was lost"

# ---- a new Caddyfile that is wrong changes nothing
cp "$SHARE/caddy/Caddyfile" "$A/good"; printf 'nonsense {\n\tnot_a_directive\n}\n' >> "$SHARE/caddy/Caddyfile"
sum() { cat "$A/caddy/Caddyfile" "$A"/caddy/sites/*.caddy | sha256sum; }
was=$(sum); caddy_apply_global 2>/dev/null && bad "a wrong Caddyfile was applied" || ok "a wrong Caddyfile is refused"
is "and no file changed" "$(sum)" "$was"
cp "$A/good" "$SHARE/caddy/Caddyfile"

# ---- the switch, with one's old site file in place
caddy_apply_global && ok "the new Caddyfile is applied" || bad "the new Caddyfile was refused"
grep -q '^https://' "$A/caddy/sites/one.caddy" && bad "one's catch-all is still there" || ok "one's own catch-all is left out"
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile > /dev/null 2>&1 && ok "the files on disk start a fresh Caddy" || bad "a restart of Caddy would fail"
site_render one "$A/one.new" "$A/one.site"; caddy_install_site one "$A/one.new" && ok "a later deploy of one with its old site file is taken" || bad "a later deploy of one is refused"
caddy_install_site two "$A/two.new" && ok "two's free names are installed" || bad "two's free names were refused"

is "one's customer domain" "$(get shop.example.test)" "one shop.example.test one /"
is "two's customer domain" "$(get clean.example.test /a)" "two clean.example.test two /a"
is "two's own site is not touched" "$(get two.test)" "two two.test - /"
is "a free name" "$(get free.two.test)" "two free.two.test two /"
is "a free name has the origin certificate" "$(issuer free.two.test)" "subject=CN = origin-test"
is "a free name nobody has" "$(code nobody.two.test)" 404
is "an unknown domain gets no certificate" "$(issuer unknown.example.test)$(code unknown.example.test)" 000
is "a domain claimed twice gets none" "$(issuer both.example.test)$(code both.example.test)" 000
grep -q '"event":"host_conflict","host":"both.example.test","claimed_by":\["one","two"\]' "$A/hosts.log" && ok "and is logged" || bad "the conflict is not logged" "$(cat "$A/hosts.log")"
# a certificate the visitor did not ask for by name does not open another host
is "an unknown Host on a known name's connection" "$(curl --noproxy '*' -sk -m 8 -o /dev/null -w '%{http_code}' --resolve shop.example.test:443:127.0.0.1 -H 'Host: unknown.example.test' https://shop.example.test/)" 404
is "a caller cannot choose the business or the host" "$(get shop.example.test / -H 'X-Almash-Slug: two' -H 'X-Forwarded-Host: clean.example.test' -H 'X-Almash-Host: clean.example.test')" "one shop.example.test one /"
is "nor on an unknown name" "$(code nobody.two.test -H 'X-Almash-Slug: two' -H 'X-Almash-Host: free.two.test')" 404
is "/internal is never public" "$(curl --noproxy '*' -sk -m 8 -o /dev/null -w '%{http_code}' --resolve shop.example.test:443:127.0.0.1 'https://shop.example.test/internal/tls-allowed?domain=shop.example.test')" 404
is "http goes to https" "$(curl --noproxy '*' -s -m 8 -o /dev/null -w '%{http_code} %{redirect_url}' --resolve shop.example.test:80:127.0.0.1 http://shop.example.test/x)" "308 https://shop.example.test/x"

# ---- one business down
kill "${PID[one]}"; sleep 21
is "one is down: two's domains go on" "$(get clean.example.test)" "two clean.example.test two /"
echo "clean.example.test late.example.test" > "$A/two.claims"
is "and a new domain of two still gets its certificate" "$(get late.example.test)" "two late.example.test two /"
is "a name one might have is not refused for good" "$(code unknown.two.test)" 404
app one 127.0.0.2; sleep 1
is "one is back" "$(get shop.example.test)" "one shop.example.test one /"

[ "$FAIL" = 0 ] && echo "white-label: ok" || { tail -n 20 "$A/caddy.log"; }
exit "$FAIL"
