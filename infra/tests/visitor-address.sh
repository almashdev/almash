#!/usr/bin/env bash
# Every service behind a site gets the visitor's address as the server knows it (infra/caddy/Caddyfile, almash_common).
#   CADDY=/path/to/caddy bash infra/tests/visitor-address.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CADDY=${CADDY:-$(command -v caddy)}; T=$(mktemp -d); P=
trap '[ -z "$P" ] || kill "$P" 2>/dev/null || true; rm -rf "$T"' EXIT
{ printf '{\n\tadmin off\n\tservers {\n'; grep -E '^\s+(trusted_proxies|client_ip_headers) ' caddy/Caddyfile; printf '\t}\n}\n'
  awk '/^\(/ {on = 1} on {print} /^}/ {on = 0}' caddy/Caddyfile   # the shared snippets
  cat <<'C'
http://127.0.0.1:18080 {
	import almash_common
	handle_path /auth/v1/* {
		reverse_proxy 127.0.0.1:18081
	}
}
http://127.0.0.1:18081 {
	respond "{header.CF-Connecting-IP}"
}
C
} > "$T/Caddyfile"
check() { # <name> <Cloudflare's ranges> <want> <curl args...>
  local name="$1" want="$3" got=""; export CF_RANGES="$2"; shift 3
  XDG_DATA_HOME="$T" XDG_CONFIG_HOME="$T" "$CADDY" run --config "$T/Caddyfile" --adapter caddyfile > "$T/log" 2>&1 & P=$!
  for _ in $(seq 1 50); do got=$(curl -sS --noproxy '*' "$@" http://127.0.0.1:18080/auth/v1/token 2>/dev/null) && break; sleep 0.1; done
  kill "$P"; wait "$P" 2>/dev/null || true; P=
  [ "$got" = "$want" ] || { echo "FAIL  $name: got '$got', want '$want'"; tail -3 "$T/log"; exit 1; }
  echo "ok    $name"
}
check "a direct call without the header" 192.0.2.0/24 127.0.0.1
check "a direct call with a header of its own" 192.0.2.0/24 127.0.0.1 -H 'CF-Connecting-IP: 198.51.100.9'
check "a call through Cloudflare" 127.0.0.0/8 198.51.100.9 -H 'CF-Connecting-IP: 198.51.100.9'
