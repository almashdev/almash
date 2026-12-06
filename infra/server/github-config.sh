#!/usr/bin/env bash
# Deploy keys and the GitHub settings every repository needs to deploy to the server (server-provision workflow).
#
#   github-config.sh keys <dir>   a new ed25519 pair for every slug of repos.conf that has no infra/keys/deploy-<slug>.pub
#                                 yet (all of them with ROTATE=true): private halves in <dir>, public halves written to
#                                 infra/keys/ (bootstrap.sh installs them as forced-command keys; committed after)
#   github-config.sh push <dir>   with ALMASH_ADMIN_TOKEN, in each repository's `production` environment (made when
#                                 missing; an existing one is not changed): the secret of repos.conf from <dir> (only
#                                 the pairs made in this run), and the variables DEPLOY_HOST, DEPLOY_KNOWN_HOSTS and,
#                                 for a business, PUBLIC_HOST (its domain); then this repository's variable
#                                 SERVER_HEALTH=on, which starts the server-health schedule
#
# ALMASH_ADMIN_TOKEN: a fine-grained token on the almashdev organisation, the repositories of repos.conf only, with
# Environments, Secrets and Variables read and write (docs/server/GO-LIVE.md). Without it `keys` makes nothing (the
# committed public keys stay) and `push` prints what to set by hand.
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
CONF="$SERVER_DIR/repos.conf"
KEYS="$REPO_ROOT/infra/keys"
rows() { grep -vE '^[[:space:]]*(#|$)' "$CONF"; }
summary() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && cat >> "$GITHUB_STEP_SUMMARY" || cat >&2; }

cmd_keys() {
  local dir="$1" slug repo secret made=()
  [ -n "${ALMASH_ADMIN_TOKEN:-}" ] || { say "keys: no ALMASH_ADMIN_TOKEN, so no key could be delivered; the committed public keys stay"; return 0; }
  install -d -m 700 "$dir" "$KEYS"
  while read -r slug repo secret; do
    if [ -s "$KEYS/deploy-$slug.pub" ] && [ "${ROTATE:-false}" != true ]; then continue; fi
    ssh-keygen -q -t ed25519 -N '' -C "deploy-$slug@almash-server" -f "$dir/$slug"
    cp "$dir/$slug.pub" "$KEYS/deploy-$slug.pub"
    made+=("$slug")
  done < <(rows)
  say "deploy keys made: ${made[*]:-none}"
}

cmd_push() {
  local dir="$1" slug repo secret ip kh domain missing=() done_=()
  ip=$(server_ip); kh=$(grep -E "^${ip}[ ,]" "$SERVER_DIR/known_hosts" | head -n 1 || true)
  [ -n "$kh" ] || die "push: no pinned host key for $ip (run the pin step first)"
  if [ -z "${ALMASH_ADMIN_TOKEN:-}" ]; then
    { echo "### GitHub settings to add by hand (no ALMASH_ADMIN_TOKEN)"; echo
      echo "In each repository: Settings > Environments > \`production\` > variables \`DEPLOY_HOST\` = the SERVER_HOST secret's value, \`DEPLOY_KNOWN_HOSTS\` = the SERVER_KNOWN_HOSTS secret's value"
      echo "(businesses also \`PUBLIC_HOST\` = their domain). Deploy key secrets cannot be made without the token."; echo; } | summary
    return 0
  fi
  export GH_TOKEN="$ALMASH_ADMIN_TOKEN"
  while read -r slug repo secret; do
    if ! gh api "repos/$repo/environments/production" > /dev/null 2>&1; then
      gh api -X PUT "repos/$repo/environments/production" > /dev/null || { missing+=("$repo: environment"); continue; }
    fi
    gh variable set DEPLOY_HOST --env production -R "$repo" --body "$ip" > /dev/null || missing+=("$repo: DEPLOY_HOST")
    gh variable set DEPLOY_KNOWN_HOSTS --env production -R "$repo" --body "$kh" > /dev/null || missing+=("$repo: DEPLOY_KNOWN_HOSTS")
    domain=$(reg_field "$slug" 8)
    if [ "$(reg_field "$slug" 7)" = biz ] && [ "$slug" != almash ] && [ -n "$domain" ]; then
      gh variable set PUBLIC_HOST --env production -R "$repo" --body "$domain" > /dev/null || missing+=("$repo: PUBLIC_HOST")
    fi
    if [ -s "$dir/$slug" ]; then
      gh secret set "$secret" --env production -R "$repo" < "$dir/$slug" > /dev/null || missing+=("$repo: $secret")
    fi
    done_+=("$slug")
  done < <(rows)
  rm -rf "$dir"
  # server-health's schedule starts now (a repository variable of this repository)
  gh variable set SERVER_HEALTH -R "${GITHUB_REPOSITORY:-almashdev/almash}" --body on > /dev/null || missing+=("SERVER_HEALTH variable")
  { echo "### GitHub settings (environment \`production\`)"; echo
    echo "- Set: ${done_[*]:-none} (DEPLOY_HOST, DEPLOY_KNOWN_HOSTS, PUBLIC_HOST; deploy keys made in this run)"
    [ "${#missing[@]}" = 0 ] || echo "- **Failed:** ${missing[*]} (the token needs Environments, Secrets and Variables write on that repository)"
    echo; } | summary
  [ "${#missing[@]}" = 0 ] || die "GitHub settings failed: ${missing[*]}"
}

case "${1:-}" in
  keys) cmd_keys "${2:?dir}" ;;
  push) cmd_push "${2:?dir}" ;;
  *) echo "usage: github-config.sh keys|push <dir>" >&2; exit 2 ;;
esac
