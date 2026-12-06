#!/usr/bin/env bash
# Publish the kit to every brand (REQ-078): builds packages/kit/dist and pushes the tag kit-v<version> (from
# packages/kit/package.json) whose commit holds only the kit: its tracked files plus dist/. Brands install it with
#   "@almash/kit": "git+https://github.com/almashdev/almash.git#kit-vX.Y.Z"
# The tag is a commit of its own (no parent), so main never carries dist/ and a brand downloads only the kit.
# A published tag is never moved: a fix is a new version. The kit-release workflow runs this on every push to main that
# changes the kit (session git proxies refuse tag pushes). By hand: from main after the kit PR merged (HEAD must be on
# origin/main):
#   scripts/kit-release.sh            build, check and push the tag
#   scripts/kit-release.sh --dry-run  build and check only (the main check is skipped)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
kit=packages/kit
version=$(node -p "require('./$kit/package.json').version")
tag="kit-v$version"
if git ls-remote --exit-code --tags origin "refs/tags/$tag" >/dev/null 2>&1; then
  echo "FAILED: $tag is already published; raise the version in $kit/package.json"; exit 1
fi
git fetch -q origin main
if [ "${1:-}" != "--dry-run" ] && ! git merge-base --is-ancestor HEAD origin/main; then
  echo "FAILED: HEAD $(git rev-parse --short HEAD) is not on origin/main; merge the kit PR first"; exit 1
fi
(cd "$kit" && npm ci --no-audit --no-fund && npm test && npm run build && node --test --experimental-strip-types --no-warnings src/package.test.ts)
if ! git diff --quiet HEAD -- "$kit" || [ -n "$(git ls-files --others --exclude-standard -- "$kit")" ]; then
  echo "FAILED: commit the kit changes first (the tag is built from HEAD:$kit plus dist/)"; exit 1
fi
gitdir=$(git rev-parse --absolute-git-dir)
index=$(mktemp); rm -f "$index"; trap 'rm -f "$index"' EXIT
export GIT_INDEX_FILE="$index"
git read-tree "HEAD:$kit"
(cd "$kit" && git --git-dir="$gitdir" --work-tree=. add -f dist)
tree=$(git write-tree)
commit=$(git commit-tree "$tree" -m "@almash/kit $version (built from almashdev/almash $(git rev-parse HEAD))")
unset GIT_INDEX_FILE
echo "$tag -> $commit (tree $tree, from $(git rev-parse --short HEAD))"
if [ "${1:-}" = "--dry-run" ]; then exit 0; fi
# the commit goes straight to the remote tag: no local tag is left behind if the push fails
git push origin "$commit:refs/tags/$tag"
