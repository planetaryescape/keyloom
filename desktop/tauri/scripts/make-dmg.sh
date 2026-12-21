#!/bin/sh
# Packages a signed keyloom.app into a compressed macOS drag-to-Applications .dmg.
#   scripts/make-dmg.sh <path/to/keyloom.app> <output.dmg>
set -eu

app="${1:?usage: make-dmg.sh <path/to/keyloom.app> <output.dmg>}"
out="${2:?usage: make-dmg.sh <path/to/keyloom.app> <output.dmg>}"

[ -d "$app" ] || { printf 'make-dmg.sh: app bundle not found: %s\n' "$app" >&2; exit 1; }
command -v hdiutil >/dev/null 2>&1 || { printf 'make-dmg.sh: hdiutil is required (macOS only)\n' >&2; exit 1; }

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT INT TERM

ditto "$app" "$stage/keyloom.app"
ln -s /Applications "$stage/Applications"

rm -f "$out"
hdiutil create \
  -volname "keyloom" \
  -srcfolder "$stage" \
  -ov \
  -format UDZO \
  "$out"

if [ -n "${APPLE_SIGNING_IDENTITY:-}" ]; then
  codesign --force --sign "$APPLE_SIGNING_IDENTITY" --timestamp "$out"
fi
