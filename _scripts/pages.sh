#!/usr/bin/env bash
# Build this site locally exactly as GitHub Pages builds it.
#
#   _scripts/pages.sh            preview at http://localhost:4000 (rebuilds on save)
#   _scripts/pages.sh build      build into _site/
#   _scripts/pages.sh compare    build the commit GitHub Pages last published and
#                                compare it, file by file, with what GitHub serves
#   _scripts/pages.sh update     move to the gem set GitHub Pages uses today
#
# Why: GitHub Pages ignores the Gemfile and builds with its own pinned gem set
# (Jekyll 3.x in safe mode, https://pages.github.com/versions.json). Another
# Jekyll gives other answers to the same Liquid: `where` with an empty value
# returns the whole list on 3.x and nothing on 4.x. This script runs GitHub's
# gem set (locked in Gemfile.lock) on the Ruby series GitHub runs, in the same
# environment (UTF-8, UTC, production), with GitHub metadata when the GitHub
# CLI is signed in.
#
# Needs: Homebrew's ruby@<series> (the script prints the exact install command
# when it is missing), and for `compare` the GitHub CLI (`gh auth login`).
# Gems go to vendor/bundle (ignored by git and by Jekyll).
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
VERSIONS_URL=https://pages.github.com/versions.json

export BUNDLE_GEMFILE="$ROOT/Gemfile" BUNDLE_PATH="$ROOT/vendor/bundle"
export LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8 TZ=UTC JEKYLL_ENV=production

say() { printf '%s\n' "$*" >&2; }
die() { say "error: $*"; exit 1; }

# owner/repo of the origin remote on GitHub.
repo_nwo() {
  git -C "$ROOT" remote get-url origin |
    sed -E 's#^(git@github\.com:|ssh://git@github\.com/|https://github\.com/)##; s#\.git$##'
}

# Value of a top-level string key in GitHub's flat versions.json.
json_get() { printf '%s' "$1" | grep -o "\"$2\": *\"[^\"]*\"" | sed -E 's/.*"([^"]*)"$/\1/'; }

# Version of a gem as resolved in Gemfile.lock.
locked_version() {
  [ -f "$ROOT/Gemfile.lock" ] || return 0
  awk -v g="$1" '$1 == g && $2 ~ /^\([0-9]/ { gsub(/[()]/, "", $2); print $2; exit }' "$ROOT/Gemfile.lock"
}

# Directory of a ruby whose MAJOR.MINOR is $1: the one on PATH, else Homebrew's ruby@$1.
ruby_dir_for() {
  local candidate
  for candidate in "$(command -v ruby || true)" "$(brew --prefix 2>/dev/null || true)/opt/ruby@$1/bin/ruby"; do
    [ -x "$candidate" ] || continue
    if [ "$("$candidate" -e 'print RUBY_VERSION[/\A\d+\.\d+/]')" = "$1" ]; then
      dirname "$candidate"
      return 0
    fi
  done
  return 1
}

VERSIONS_JSON=$(curl -fsS --max-time 10 "$VERSIONS_URL" 2>/dev/null || true)

# The Ruby series: GitHub's own when it can be read, else the one vendor/ was built with.
setup_ruby() {
  local series=""
  [ -n "$VERSIONS_JSON" ] && series=$(json_get "$VERSIONS_JSON" ruby | cut -d. -f1,2)
  if [ -z "$series" ]; then
    series=$(ls "$BUNDLE_PATH/ruby" 2>/dev/null | sort -V | tail -1 | cut -d. -f1,2)
    [ -n "$series" ] || die "cannot read $VERSIONS_URL (offline?) and no gems are installed yet"
    say "note: offline, using Ruby $series from vendor/bundle"
  fi
  local dir
  dir=$(ruby_dir_for "$series") || die "GitHub Pages builds with Ruby $series. Install it with:  brew install ruby@$series"
  export PATH="$dir:$PATH"
}

# Warn when GitHub has moved past the gem set locked here.
check_drift() {
  [ -n "$VERSIONS_JSON" ] || return 0
  local want have
  want=$(json_get "$VERSIONS_JSON" github-pages)
  have=$(locked_version github-pages)
  if [ -n "$want" ] && [ "$want" != "$have" ]; then
    say "warning: GitHub Pages uses github-pages $want, Gemfile.lock has ${have:-none}."
    say "         Run _scripts/pages.sh update, then commit Gemfile and Gemfile.lock."
    return 1
  fi
}

# Pin the Gemfile to GitHub's github-pages version and re-lock. An exact pin is
# required: left open, the resolver may settle on an ancient release.
cmd_update() {
  [ -n "$VERSIONS_JSON" ] || die "cannot read $VERSIONS_URL"
  local want
  want=$(json_get "$VERSIONS_JSON" github-pages)
  [ -n "$want" ] || die "no github-pages version in $VERSIONS_URL"
  grep -qE '^gem "github-pages", "= [^"]+"' "$ROOT/Gemfile" || die "Gemfile has no exact github-pages pin to update"
  sed -i '' -E "s/^(gem \"github-pages\", \"= )[^\"]+\"/\1$want\"/" "$ROOT/Gemfile"
  bundle lock --update
  bundle install
  check_drift || die "Gemfile.lock does not match GitHub Pages after the update"
  say "github-pages $want locked: commit Gemfile and Gemfile.lock."
}

# GitHub metadata (site.github, and the site URL the sitemap uses) as on GitHub.
setup_github_env() {
  export PAGES_REPO_NWO
  PAGES_REPO_NWO=$(repo_nwo)
  if command -v gh >/dev/null 2>&1 && JEKYLL_GITHUB_TOKEN=$(gh auth token 2>/dev/null); then
    export JEKYLL_GITHUB_TOKEN
  else
    say "warning: GitHub CLI not signed in; site.github and sitemap URLs will differ from the live site"
  fi
}

install_gems() {
  BUNDLE_FROZEN=true bundle check >/dev/null 2>&1 || BUNDLE_FROZEN=true bundle install
}

jekyll() { BUNDLE_FROZEN=true bundle exec jekyll "$@"; }

cmd_compare() {
  command -v gh >/dev/null 2>&1 || die "compare needs the GitHub CLI (gh)"
  local repo build status commit host base ip scheme
  repo=$(repo_nwo)
  build=$(gh api "repos/$repo/pages/builds/latest" --jq '.status + " " + .commit')
  status=${build%% *}
  commit=${build#* }
  [ "$status" = built ] || die "the latest GitHub Pages build is '$status', not 'built'"
  git -C "$ROOT" cat-file -e "$commit^{commit}" 2>/dev/null || git -C "$ROOT" fetch --quiet origin
  say "GitHub Pages last published commit ${commit:0:7}"

  work=$(mktemp -d) # global: the EXIT trap reads it after this function returns
  trap 'rm -rf "$work"' EXIT
  mkdir "$work/src" "$work/live"
  git -C "$ROOT" archive "$commit" | tar -x -C "$work/src"

  # Ask GitHub's own servers, not the domain's public address: a CDN in front of
  # the domain may rewrite pages (e-mail obfuscation and the like).
  [ -f "$work/src/CNAME" ] || die "compare supports sites published on a custom domain (CNAME)"
  host=$(tr -d '[:space:]' < "$work/src/CNAME")
  ip=$(dig +short "${repo%%/*}.github.io" | grep -E '^[0-9.]+$' | head -1)
  [ -n "$ip" ] || die "cannot resolve ${repo%%/*}.github.io"
  scheme=https
  curl -fsSI --max-time 10 --resolve "$host:443:$ip" "https://$host/" >/dev/null 2>&1 || scheme=http
  base="$scheme://$host"
  fetch() { curl -sS --max-time 30 --resolve "$host:443:$ip" --resolve "$host:80:$ip" "$@"; }

  # Pin site.time to the build time GitHub used, as its sitemap publishes it;
  # anything printed from site.time then matches byte for byte.
  local overlay="$work/time.yml" t
  t=$(fetch -f "$base/sitemap.xml" 2>/dev/null | grep -o '<lastmod>[^<]*' | sed 's/<lastmod>//' | sort | tail -1 || true)
  if [ -n "$t" ]; then printf 'time: "%s"\n' "$t" > "$overlay"; else : > "$overlay"; say "note: no sitemap; build-time stamps will differ"; fi

  (cd "$work/src" && jekyll build --quiet -s . -d "$work/site" --config "_config.yml,$overlay")

  local same=0 reordered=0 differ=0 missing=0 rel code url
  while IFS= read -r rel; do
    url="$base/${rel// /%20}"
    mkdir -p "$work/live/$(dirname "$rel")"
    code=$(fetch -o "$work/live/$rel" -w '%{http_code}' "$url")
    if [ "$code" != 200 ]; then
      say "MISSING on GitHub ($code): /$rel"; missing=$((missing + 1))
    elif cmp -s "$work/site/$rel" "$work/live/$rel"; then
      same=$((same + 1))
    elif [ "$rel" = sitemap.xml ] && [ "$(url_blocks "$work/site/$rel")" = "$(url_blocks "$work/live/$rel")" ]; then
      say "ORDER/TIME only: /$rel (same pages; GitHub lists files in another order, and"
      say "  stamps plain HTML files with the time of its own checkout)"
      reordered=$((reordered + 1))
    else
      say "DIFFERS: /$rel"; differ=$((differ + 1))
      diff -u "$work/live/$rel" "$work/site/$rel" | head -20 >&2 || true
    fi
  done < <(cd "$work/site" && find . -type f | sed 's#^\./##' | sort)

  # Pages GitHub lists in its sitemap but the local build did not produce.
  local loc
  for loc in $(grep -o '<loc>[^<]*' "$work/live/sitemap.xml" 2>/dev/null | sed -E 's#<loc>https?://[^/]+/##'); do
    case "$loc" in */ | "") loc="${loc}index.html" ;; esac
    [ -f "$work/site/$loc" ] || { say "ONLY on GitHub: /$loc"; differ=$((differ + 1)); }
  done

  say "identical: $same, order/time only: $reordered, different: $differ, missing on GitHub: $missing"
  [ $((differ + missing)) -eq 0 ]
}

# The <url> entries of a sitemap without <lastmod>, sorted: the pages it lists,
# whatever their order and file timestamps.
url_blocks() {
  perl -0777 -ne 'while (m#(<url>.*?</url>)#gs) { (my $u = $1) =~ s#<lastmod>[^<]*</lastmod>##; print "$u\n" }' "$1" | sort
}

cmd="${1:-serve}"
[ $# -gt 0 ] && shift
case "$cmd" in
  serve | build | compare | update) ;;
  *) die "unknown command '$cmd' (serve, build, compare, update)" ;;
esac

setup_ruby
setup_github_env
cd "$ROOT"

case "$cmd" in
  update) cmd_update ;;
  *)
    check_drift || true
    install_gems
    case "$cmd" in
      serve) jekyll serve "$@" ;;
      build) jekyll build "$@" ;;
      compare) cmd_compare ;;
    esac
    ;;
esac
