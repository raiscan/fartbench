#!/bin/sh
# Writes orchestra/web/version.json, the build number the page shows (top right, and in the credits) so a human can
# see an update has landed. Run by .github/workflows/stamp-version.yml on every push to shrillfarttonic.
#   version: the commits on the branch's first-parent line, not counting these stamps (so it only ever goes up)
#   commit, at: the commit being stamped and when it was made (UTC)
set -e
cd "$(git rev-parse --show-toplevel)"
base=HEAD
case "$(git log -1 --format=%s HEAD)" in "Stamp site version"*) base=HEAD^ ;; esac
n=$(git rev-list --count --first-parent --invert-grep --grep='^Stamp site version' "$base")
sha=$(git rev-parse --short=7 "$base")
at=$(TZ=UTC git log -1 --date=format-local:'%Y-%m-%dT%H:%MZ' --format=%cd "$base")
printf '{ "version": %s, "commit": "%s", "at": "%s" }\n' "$n" "$sha" "$at" > orchestra/web/version.json
cat orchestra/web/version.json
