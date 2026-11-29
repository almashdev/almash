# shellcheck shell=bash
# almash cert install <domain> | cert status, and the `tls` lines of the Caddy site files (docs/server/RUNBOOK.md).
# Sourced by bin/almash.
#
# Certificates: a Cloudflare Origin CA certificate for each domain of businesses.conf and *.domain (15 years), made by
# the server-provision workflow through Cloudflare's API on GitHub's runner and sent here over SSH. The Cloudflare
# token never reaches this server. Cloudflare's proxy trusts the certificate under SSL "Full (strict)"; a browser
# does not, so every hostname using one must stay proxied (orange cloud). A site whose hosts no installed certificate
# covers keeps Let's Encrypt (Caddy's automatic HTTPS), e.g. Zillions' on-demand custom domains.

CERT_DIR="$A/caddy/certs"

# cert_ok <domain> [dir]: the pair in dir (default certs/<domain>) exists, matches, covers <domain> and *.<domain>,
# and is valid for 30 more days
cert_ok() {
  local d="${2:-$CERT_DIR/$1}" san
  [ -s "$d/cert.pem" ] && [ -s "$d/key.pem" ] || return 1
  [ "$(openssl x509 -in "$d/cert.pem" -noout -pubkey 2>/dev/null)" = "$(openssl pkey -in "$d/key.pem" -pubout 2>/dev/null)" ] || return 1
  openssl x509 -in "$d/cert.pem" -noout -checkend $((30 * 86400)) > /dev/null 2>&1 || return 1
  san=$(openssl x509 -in "$d/cert.pem" -noout -ext subjectAltName 2>/dev/null | tr ',' '\n' | sed -n 's/^[[:space:]]*DNS://p')
  grep -qxF "$1" <<<"$san" && grep -qxF "*.$1" <<<"$san"
}

# site_tls <file>: after every site address line whose hosts one installed certificate covers (the domain itself,
# *.domain or one label below it), a `tls` line with that pair. Idempotent: an existing tls line is kept as it is.
# A site block right after a comment that says "DNS only" (for instance calls.almash.ca, the LiveKit signalling that
# Cloudflare cannot proxy) never gets one: browsers reach it directly and refuse the Origin CA certificate, so it keeps
# Caddy's publicly trusted Let's Encrypt certificate (reference platform r50 f4df37d3 and hotfix 2 97e9b615: a
# wildcard Origin CA certificate on api. and meet. broke sign-in, file links and calls).
site_tls() {
  local f="$1" have="" d
  for d in $(reg_domains); do cert_ok "$d" && have="$have $d"; done
  [ -n "$have" ] || return 0
  awk -v have="$have" '
    function cover(h,   n, i, d, D) {
      n = split(have, D, " ")
      for (i = 1; i <= n; i++) {
        d = D[i]
        if (h == d || h == "*." d) return d
        if (length(h) > length(d) + 1 && substr(h, length(h) - length(d)) == "." d && index(substr(h, 1, length(h) - length(d) - 1), ".") == 0) return d
      }
      return ""
    }
    pending != "" { if ($0 !~ /^[[:space:]]*tls[[:space:]]/) print "\ttls /etc/caddy/certs/" pending "/cert.pem /etc/caddy/certs/" pending "/key.pem"; pending = "" }
    /^[[:space:]]*#/ { dnsonly = (tolower($0) ~ /dns only|dns-only/); print; next }
    /^[a-z0-9*][^({#@]*\{[[:space:]]*$/ && $0 !~ /^https?:\/\// && dnsonly { dnsonly = 0; print; next }
    /^[a-z0-9*][^({#@]*\{[[:space:]]*$/ && $0 !~ /^https?:\/\// {
      line = $0; sub(/\{[[:space:]]*$/, "", line); gsub(/,/, " ", line)
      n = split(line, H, " "); dom = ""; ok = (n > 0)
      for (i = 1; i <= n; i++) { c = cover(H[i]); if (c == "" || (dom != "" && c != dom)) { ok = 0; break }; dom = c }
      print; if (ok) pending = dom; next
    }
    { if (NF) dnsonly = 0; print }
  ' "$f" > "$f.tls" && cat "$f.tls" > "$f" && rm -f "$f.tls"
}

# tls_refresh: re-applies site_tls to every installed site file (after a certificate arrives); Caddy validates each
tls_refresh() {
  local f t
  for f in "$A"/caddy/sites/*.caddy; do
    [ -f "$f" ] || continue
    t=$(mktemp); CLEANUP_DIRS+=("$t"); cp "$f" "$t"; site_tls "$t"
    cmp -s "$t" "$f" || caddy_install_site "$(basename "$f" .caddy)" "$t" || true
  done
}

cmd_cert() {
  local sub="${1:-}" dom="${2:-}" w end
  case "$sub" in
    install)
      # stdin: the certificate PEM, then the private key PEM
      reg_domains | grep -qxF "$dom" || die "cert install: '$dom' is not a domain in businesses.conf"
      w=$(work_dir cert)
      cat > "$w/bundle.pem"
      awk '/BEGIN CERTIFICATE/,/END CERTIFICATE/' "$w/bundle.pem" > "$w/cert.pem"
      awk '/BEGIN .*PRIVATE KEY/,/END .*PRIVATE KEY/' "$w/bundle.pem" > "$w/key.pem"
      install -d -m 700 "$CERT_DIR" "$w/pair"
      install -m 644 "$w/cert.pem" "$w/pair/cert.pem"; install -m 600 "$w/key.pem" "$w/pair/key.pem"
      rm -f "$w/bundle.pem" "$w/key.pem"
      cert_ok "$dom" "$w/pair" || die "cert install: the pair does not match, does not cover $dom and *.$dom, or ends within 30 days"
      # swapped in whole; the previous pair is kept as <domain>.prev
      rm -rf "$CERT_DIR/$dom.prev"; [ -d "$CERT_DIR/$dom" ] && mv "$CERT_DIR/$dom" "$CERT_DIR/$dom.prev"
      install -d -m 700 "$CERT_DIR/$dom"
      install -m 644 "$w/pair/cert.pem" "$CERT_DIR/$dom/cert.pem"; install -m 600 "$w/pair/key.pem" "$CERT_DIR/$dom/key.pem"
      rm -rf "$w/pair"
      end=$(openssl x509 -in "$CERT_DIR/$dom/cert.pem" -noout -enddate | cut -d= -f2)
      say "certificate for $dom and *.$dom installed (until $end)"
      tls_refresh ;;
    status)
      # one line per domain: <domain> ok <end date> | missing
      for dom in $(reg_domains); do
        if cert_ok "$dom"; then echo "$dom ok $(openssl x509 -in "$CERT_DIR/$dom/cert.pem" -noout -enddate | cut -d= -f2)"
        else echo "$dom missing"; fi
      done ;;
    *) die "usage: almash cert install <domain> (PEM certificate then key on stdin) | almash cert status" ;;
  esac
}
