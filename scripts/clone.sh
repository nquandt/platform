#!/usr/bin/env bash
# Clone the product repositories into repos/. If a clone exists, fetch it and fast-forward its current branch.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$root/repos"
while IFS= read -r line || [ -n "$line" ]; do
  repo="$(echo "${line%%#*}" | tr -d '[:space:]')"
  [ -z "$repo" ] && continue
  dest="$root/repos/${repo##*/}"
  if [ -d "$dest/.git" ]; then
    echo "update $repo"
    git -C "$dest" fetch --prune
    git -C "$dest" pull --ff-only || echo "  skip fast-forward for $repo (local changes or no upstream)"
  else
    echo "clone $repo"
    git clone "https://github.com/$repo.git" "$dest"
  fi
done < "$root/scripts/repos.txt"
