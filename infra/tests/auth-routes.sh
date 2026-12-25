#!/usr/bin/env bash
# REQ-112: which routes of a business's sign-in service (/auth/v1) the public can reach, asked of a real Caddy with pretend
# services behind it. The template opens the health check only; a business that needs more says so in its own infra/site.caddy.
#   CADDY=/path/to/caddy bash infra/tests/auth-routes.sh                          the template
#   CADDY=... bash infra/tests/auth-routes.sh <site.caddy> "<METHOD path>" ...    a business's own file and the routes it opens
set -euo pipefail
CADDY=${CADDY:-$(command -v caddy)}; ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE="$ROOT/caddy/sites/biz.caddy.tmpl"; OPEN=("GET /health")
if [ $# -gt 0 ]; then SITE=$(readlink -f "$1"); shift; OPEN=("$@"); fi
T=$(mktemp -d); P=; trap '[ -z "$P" ] || kill "$P" 2>/dev/null || true; rm -rf "$T"' EXIT
export CF_RANGES=192.0.2.0/24
{ printf '{\n\tadmin off\n\thttp_port 18090\n\tservers {\n'; grep -E '^\s+(trusted_proxies|client_ip_headers) ' "$ROOT/caddy/Caddyfile"; printf '\t}\n}\n'
  awk '/^\(/ {on = 1} on {print} /^}/ {on = 0}' "$ROOT/caddy/Caddyfile"   # the shared snippets
  # the site as the server gets it, without certificates, its services on this machine
  sed -E -e 's/__SLUG__/demo/g' -e 's/__DOMAIN__/demo.test/g' -e 's#^(www\.|api\.|\*\.)?[a-z0-9.-]+ \{#http://&#' \
    -e 's#(reverse_proxy )[a-z]+-auth:9999#\1127.0.0.1:18091#' -e 's#(reverse_proxy )[a-z]+-(rest|storage):[0-9]+#\1127.0.0.1:18092#' "$SITE"
  # shellcheck disable=SC2016
  printf 'http://:18091 {\n\tbind 127.0.0.1\n\trespond "auth {method} {uri}"\n}\nhttp://:18092 {\n\tbind 127.0.0.1\n\trespond "other {uri}"\n}\n'
} > "$T/Caddyfile"
API=$(sed -nE 's#^http://(api\.[a-z0-9.-]+) \{#\1#p' "$T/Caddyfile"); [ -n "$API" ] || { echo "FAIL  no api site in $SITE"; exit 1; }
XDG_DATA_HOME="$T" XDG_CONFIG_HOME="$T" "$CADDY" run --config "$T/Caddyfile" --adapter caddyfile > "$T/log" 2>&1 & P=$!
ask() { # ask <method> <path> [curl args...]: the status and the body
  local m="$1" p="$2"; shift 2
  curl -sS --noproxy '*' --path-as-is -X "$m" -H "Host: $API" -w ' %{http_code}' "$@" "http://127.0.0.1:18090$p"
}
for _ in $(seq 1 50); do ask GET / > /dev/null 2>&1 && break; sleep 0.1; done
ask GET / > /dev/null || { tail -5 "$T/log"; exit 1; }
fail=0
is() { if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: got '$2', want '$3'"; fail=1; fi; }
open() { printf '%s\n' "${OPEN[@]}" | grep -qxF "$1"; }
J=(-H 'content-type: application/json;charset=UTF-8' -d '{}')

# every route of the service (its own list, v2.197), asked with every method: open when named, else 404
for path in /health /settings /signup /otp /magiclink /recover /resend /verify /token /token?grant_type=password \
  /token?grant_type=refresh_token /token?grant_type=pkce /token?grant_type=id_token /token?grant_type=web3 /logout /user \
  /reauthenticate /user/identities/authorize /factors /factors/x/verify /authorize /callback /invite /sso /sso/saml/acs \
  /admin/users /admin/generate_link /admin/users/x /passkeys/authentication/options /oauth/token /.well-known/jwks.json ''; do
  for m in GET POST PUT PATCH DELETE OPTIONS; do
    body=(); [ "$m" = POST ] && body=("${J[@]}")
    got=$(ask "$m" "/auth/v1$path" "${body[@]}")
    want=" 404"; open "$m $path" && want="auth $m $path 200"
    if [ "$got" != "$want" ]; then is "$m $path" "$got" "$want"; elif [ "$want" != " 404" ]; then echo "ok    open: $m $path"; fi
  done
done
[ "$fail" = 1 ] || echo "ok    every other route and method is a 404"

# ways round a list of names
for p in /auth/v1/health/../signup /auth/v1/health%2f..%2fsignup /auth/v1//signup //auth/v1/signup /auth//v1/signup /AUTH/V1/SIGNUP \
  /auth/v1/%73ignup /auth/v1/signup/ /auth/v1/health/signup /rest/v1/../../auth/v1/signup; do
  got=$(ask POST "$p" "${J[@]}"); case "$got" in auth*) is "not reached: $p" "$got" " 404" ;; *) echo "ok    not reached: $p" ;; esac
done
tok="/auth/v1/token?grant_type"
for q in "=refresh_token&grant_type=password" "=password&grant_type=refresh_token" "=pkce%26grant_type=password"; do
  is "a second grant_type: $q" "$(ask POST "$tok$q" "${J[@]}")" " 404"
done
for p in "$tok=refresh_token" "$tok=pkce"; do
  is "a form that asks for a password: $p" "$(ask POST "$p" -d 'grant_type=password&username=a')" " 404"
  is "a file form: $p" "$(ask POST "$p" -F grant_type=password)" " 404"
  is "a second content type: $p" "$(ask POST "$p" -H 'content-type: application/json' -H 'content-type: application/x-www-form-urlencoded' --data-raw 'grant_type=password')" " 404"
done

# the services beside it are as they were
is "REST is untouched" "$(ask GET /rest/v1/x?y=1)" "other /x?y=1 200"
is "Storage is untouched" "$(ask GET /storage/v1/object/x)" "other /object/x 200"
exit "$fail"
