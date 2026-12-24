#!/usr/bin/env bash
#
# The version this commit on main is released as: the last release, raised by
# what has been merged since. Nobody writes the number down anywhere.
#
#   label `major` on the pull request    major
#   branch fix/, docs/ or chore/         patch
#   any other branch                     minor
#   a commit pushed without a request    patch
#
# The largest one wins, because a push can cancel the run before it and then
# has that run's pull request to release too. Needs the full history, the tags,
# and `gh` with GH_REPO and GH_TOKEN set.

set -euo pipefail

last=$(git tag --list 'v[0-9]*' --merged HEAD --sort=-version:refname | sed -n 1p)

if [ -z "$last" ]; then
  echo 1.0.0
  exit
fi

IFS=. read -r major minor patch <<< "${last#v}"
level=0 # 0 nothing new, 1 patch, 2 minor, 3 major

commits=$(git rev-list --first-parent "$last..HEAD")
for commit in $commits; do
  bump=$(gh api "repos/$GH_REPO/commits/$commit/pulls" --jq '
    [ .[] | select(.merged_at)
      | if any(.labels[]; .name == "major") then 3
        elif .head.ref | test("^(fix|docs|chore)/") then 1
        else 2 end
    ] | max // 1')
  if [ "$bump" -gt "$level" ]; then level=$bump; fi
done

case $level in
  1) patch=$((patch + 1)) ;;
  2) minor=$((minor + 1)) patch=0 ;;
  3) major=$((major + 1)) minor=0 patch=0 ;;
esac

echo "$major.$minor.$patch"
