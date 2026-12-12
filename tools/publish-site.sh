#!/bin/zsh
# Publish notchpress.space.fast (landing page, blog, Help docs, and the
# WordPress.com sign-in service) with your signed-in Spacefast CLI.
#
#   zsh tools/publish-site.sh --dry-run     show what would be published
#   zsh tools/publish-site.sh preview       publish a preview version, live site untouched
#   zsh tools/publish-site.sh production    publish live, then check the sign-in routes
#
# The Space serves the sign-in routes from functions/ and src/broker.js. A
# publish without them removes /callback and /exchange, and every released
# NotchPress loses WordPress.com sign-in. This script always includes them and
# refuses to run if any is missing. It never publishes README, package.json,
# test/, blog-src/ or docs-src/.
#
# Help (/docs/, /llms.txt, /llms-full.txt) is built from the app repo's docs/help
# at its latest release tag, so the live docs match the version people download.
# NP_DOCS_REF=<tag or branch> builds from another ref instead (say, main for a
# docs-only fix between releases).
set -euo pipefail

SPACE=spc_ef2d68aecc6440d8977c7abfc5a736fb
SITE=https://notchpress.space.fast
mode=${1:-}
case $mode in
  --dry-run|preview|production) ;;
  *) print -u2 "usage: zsh tools/publish-site.sh --dry-run | preview | production"; exit 2 ;;
esac

repo=$(git -C "${0:A:h}" rev-parse --show-toplevel)
src=$repo
stage=${NP_SITE_STAGE:-$HOME/Library/Developer/NotchPress/site-publish}

sf whoami >/dev/null 2>&1 || { print -u2 "Spacefast CLI isn't signed in. Run: sf login"; exit 1; }

# The blog output must match its Markdown sources.
node "$src/blog-src/build.mjs" >/dev/null
if ! git -C "$repo" diff --quiet -- index.html blog || \
   [[ -n $(git -C "$repo" status --porcelain -- blog) ]]; then
  print -u2 "The blog build changed files. Commit them, then publish."
  exit 1
fi

required=(index.html functions/callback.js functions/exchange.js functions/health.js src/broker.js docs/index.html docs/search.json llms.txt llms-full.txt)
rm -rf "$stage"
mkdir -p "$stage"
(cd "$src" && rsync -a --relative index.html assets blog functions/callback.js functions/exchange.js functions/health.js src/broker.js "$stage/")

# Help, from the app repo (writes docs/, llms.txt and llms-full.txt into the stage)
# If it can't build, stop: publishing without it would take the live docs down.
docs_args=(--out "$stage")
[[ -n ${NP_DOCS_REF:-} ]] && docs_args+=(--ref "$NP_DOCS_REF")
node "$src/docs-src/build.mjs" "${docs_args[@]}" || { print -u2 "Couldn't build Help. Nothing was published."; exit 1; }
for f in $required; do
  [[ -s $stage/$f ]] || { print -u2 "Missing $f in the publish. Stopping."; exit 1; }
done
print "Publishing $(cd "$stage" && find . -type f | wc -l | tr -d ' ') files from $stage"

rev=$(git -C "$repo" rev-parse --short HEAD)
args=("$stage" --space "$SPACE" --message "Site from $rev" --yes --non-interactive)
case $mode in
  --dry-run)  sf publish "${args[@]}" --dry-run; exit 0 ;;
  preview)    sf publish "${args[@]}" --target preview --wait; exit 0 ;;
  production) sf publish "${args[@]}" --target production --wait ;;
esac

# Check the live sign-in routes and the blog.
fail=0
check() { # path, expected status, optional body pattern
  local body code
  body=$(curl -sS -m 20 -w '\n%{http_code}' "$SITE$1") || { print -u2 "FAIL $1 (no response)"; fail=1; return; }
  code=${body##*$'\n'}; body=${body%$'\n'*}
  if [[ $code != $2 ]] || [[ -n ${3:-} && $body != *$3* ]]; then
    print -u2 "FAIL $1 (HTTP $code)"; fail=1
  else
    print "ok   $1"
  fi
}
check /health 200 '"configured":true'
check /callback 400
check /blog/ 200
check /blog/feed.xml 200
check / 200
check /docs/ 200 'NotchPress Help'
check /docs/start/install.md 200 'title: Install NotchPress'
check /llms.txt 200 '# NotchPress'
if (( fail )); then
  print -u2 "\nSomething is wrong on the live site. Roll back in Spacefast (Deployments) to the previous version."
  exit 1
fi
print "\nLive at $SITE"
