#!/bin/sh
# Sign Rust before embedding, the final Bun CLI with --bun-cli, or a disk image with --dmg. Rust never gets Bun's JIT entitlements.
set -eu
umask 077
kind=helper
case "${1:-}" in
  --bun-cli) kind=cli; shift ;;
  --dmg) kind=dmg; shift ;;
esac
[ "$#" -eq 1 ] || { echo 'Usage: sign-device-helper.sh [--bun-cli | --dmg] file' >&2; exit 1; }
helper="$1"
[ "$(uname -s)" = Darwin ] || exit 0
if [ "$kind" = cli ]; then
  : "${APPLE_CERT_P12_BASE64:?Standalone CLI requires a Developer ID certificate}"
  : "${APPLE_CERT_PASSWORD:?}"
  : "${APPLE_SIGNING_IDENTITY_NAME:?}"
  if ! { [ -n "${APPLE_API_KEY_ID:-}" ] && [ -n "${APPLE_API_ISSUER_ID:-}" ] && [ -n "${APPLE_API_KEY_P8:-}" ]; } &&
     ! { [ -n "${APPLE_ID_NAME:-}" ] && [ -n "${APPLE_APP_PASSWORD:-}" ] && [ -n "${APPLE_TEAM_ID_VALUE:-}" ]; }; then
    echo '::error::Standalone CLI requires notarization credentials.' >&2
    exit 1
  fi
  entitlements="${0%/*}/../desktop/tauri/src-tauri/Entitlements.plist"
  [ -f "$entitlements" ] || { echo '::error::Bun entitlements file is missing.' >&2; exit 1; }
fi
if [ -z "${APPLE_CERT_P12_BASE64:-}" ]; then
  if [ "$kind" = dmg ]; then echo '::warning::No signing certificate: the disk image is unsigned.'; exit 0; fi
  codesign --force --sign - "$helper"
  echo '::warning::Helper is ad-hoc signed, not Developer ID signed or notarised.'
  exit 0
fi
: "${RUNNER_TEMP:?CI runner temp is required}"
: "${APPLE_CERT_PASSWORD:?}"
: "${APPLE_SIGNING_IDENTITY_NAME:?}"
keychain="$RUNNER_TEMP/$kind-$(uuidgen).keychain-db"
cert="$RUNNER_TEMP/$kind-cert-$(uuidgen).p12"
key="$RUNNER_TEMP/$kind-notary-$(uuidgen).p8"
archive="$RUNNER_TEMP/$kind-$(uuidgen).zip"
echo 'helper-signing: snapshot user search list'
original_keychains="$(security list-keychains -d user)"
set --
# security prints one quoted path per line. Preserve spaces and quotes without eval.
while IFS= read -r line; do
  [ -n "$line" ] || continue
  case "$line" in
    *\"*\") chain="${line#*\"}"; chain="${chain%\"}" ;;
    *) echo '::error::Unexpected keychain search-list format'; exit 1 ;;
  esac
  set -- "$@" "$chain"
done <<EOF
$original_keychains
EOF
cleanup() {
  echo 'helper-signing: restore user search list'
  security list-keychains -d user -s "$@" || true
  rm -f "$cert" "$key" "$archive"
  security delete-keychain "$keychain" || true
}
trap 'cleanup "$@"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
password="$(uuidgen)"
echo 'helper-signing: create and unlock temporary keychain'
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
printf '%s' "$APPLE_CERT_P12_BASE64" | base64 --decode > "$cert"
echo 'helper-signing: import identity'
security import "$cert" -P "$APPLE_CERT_PASSWORD" -A -t cert -f pkcs12 -k "$keychain"
echo 'helper-signing: configure key partition ACL'
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain"
# codesign --keychain still requires its keychain on the user's search list.
echo 'helper-signing: register temporary keychain on user search list'
security list-keychains -d user -s "$keychain" "$@"
echo 'helper-signing: codesign'
if [ "$kind" = cli ]; then
  codesign --force --options runtime --timestamp --keychain "$keychain" --sign "$APPLE_SIGNING_IDENTITY_NAME" --entitlements "$entitlements" "$helper"
elif [ "$kind" = dmg ]; then
  codesign --force --timestamp --keychain "$keychain" --sign "$APPLE_SIGNING_IDENTITY_NAME" "$helper"
else
  codesign --force --options runtime --timestamp --keychain "$keychain" --sign "$APPLE_SIGNING_IDENTITY_NAME" "$helper"
fi
echo 'helper-signing: verify signature'
if [ "$kind" = cli ]; then
  codesign --verify --strict '-R=anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$helper"
else
  codesign --verify --strict "$helper"
fi
# Each executable needs its own ticket. The app cannot expose helper bytes hidden in Bun's asset blob.
if [ "$kind" = dmg ]; then
  submission="$helper"
else
  submission="$archive"
  ditto -c -k --keepParent "$helper" "$archive"
fi
echo "helper-signing: notarise $kind"
result="$RUNNER_TEMP/$kind-notary-result.json"
if [ -n "${APPLE_API_KEY_ID:-}" ] && [ -n "${APPLE_API_ISSUER_ID:-}" ] && [ -n "${APPLE_API_KEY_P8:-}" ]; then
  printf '%s' "$APPLE_API_KEY_P8" > "$key"
  xcrun notarytool submit "$submission" --key "$key" --key-id "$APPLE_API_KEY_ID" --issuer "$APPLE_API_ISSUER_ID" --wait --timeout 10m --output-format json > "$result"
elif [ -n "${APPLE_ID_NAME:-}" ] && [ -n "${APPLE_APP_PASSWORD:-}" ] && [ -n "${APPLE_TEAM_ID_VALUE:-}" ]; then
  xcrun notarytool submit "$submission" --apple-id "$APPLE_ID_NAME" --password "$APPLE_APP_PASSWORD" --team-id "$APPLE_TEAM_ID_VALUE" --wait --timeout 10m --output-format json > "$result"
else
  echo "::warning::Signed $kind is not notarised: no existing notarisation credentials."
  exit 0
fi
jq -e '.status == "Accepted"' "$result"
if [ "$kind" = dmg ]; then xcrun stapler staple "$helper"; fi
# Standalone Mach-O tickets are published online by Apple; stapler does not staple a standalone executable.
