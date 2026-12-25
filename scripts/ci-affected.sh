#!/usr/bin/env bash
set -euo pipefail

if [ "$GITHUB_REF" = refs/heads/main ] || [ "$GITHUB_EVENT_NAME" = workflow_dispatch ]; then
  base="$(git describe --tags --abbrev=0 --match 'v*' HEAD^1 2>/dev/null || true)"
else
  base="$(git merge-base origin/main HEAD 2>/dev/null || true)"
fi

files=""
if [ -n "$base" ]; then
  files="$(git diff --name-only --no-renames "$base" HEAD)"
fi

device_helper=false
desktop=false
if [ -z "$files" ]; then
  device_helper=true
  desktop=true
fi
while IFS= read -r file; do
  case "$file" in
    "") continue ;;
    desktop/* | .github/* | scripts/ci-affected.sh) desktop=true ;;
  esac
  case "$file" in
    docs/* | site/*) ;;
    */*) device_helper=true ;;
    *.md) ;;
    *) device_helper=true ;;
  esac
done <<< "$files"

echo "device_helper=$device_helper"
echo "desktop=$desktop"
