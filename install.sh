#!/bin/sh
# Installs the keyloom CLI (or the Apple Silicon desktop app with --desktop) from a GitHub release and verifies SHA-256.
#
#   install.sh                     install the latest CLI binary
#   install.sh --desktop           install keyloom.app on Apple Silicon macOS and link the CLI
#   install.sh --version v0.1.0    install a specific release
#
# Environment:
#   KEYLOOM_INSTALL_DIR    where to put the CLI binary/link (default: $HOME/.local/bin)
#   KEYLOOM_APP_DIR        where to put keyloom.app with --desktop (default: /Applications)
#   KEYLOOM_DOWNLOAD_BASE  release base URL, for mirrors and tests
#                          (default: https://github.com/planetaryescape/keyloom/releases)
set -eu

DEFAULT_BASE="https://github.com/planetaryescape/keyloom/releases"
BASE="${KEYLOOM_DOWNLOAD_BASE:-$DEFAULT_BASE}"
INSTALL_DIR="${KEYLOOM_INSTALL_DIR:-$HOME/.local/bin}"
APP_DIR="${KEYLOOM_APP_DIR:-/Applications}"
VERSION=""
DESKTOP=0
case "$INSTALL_DIR" in /*) ;; *) INSTALL_DIR="$PWD/$INSTALL_DIR" ;; esac
case "$APP_DIR" in /*) ;; *) APP_DIR="$PWD/$APP_DIR" ;; esac

die() {
  printf 'install.sh: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<USAGE
usage: install.sh [--version vX.Y.Z] [--desktop]

Installs keyloom to \$KEYLOOM_INSTALL_DIR (default \$HOME/.local/bin).
With --desktop on Apple Silicon macOS, installs keyloom.app into \$KEYLOOM_APP_DIR
(default /Applications) and links its bundled CLI into \$KEYLOOM_INSTALL_DIR.
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --version)
      [ $# -ge 2 ] || die "--version needs a value, for example --version v0.1.0"
      VERSION="$2"
      shift 2
      ;;
    --version=*)
      VERSION="${1#--version=}"
      shift
      ;;
    --desktop)
      DESKTOP=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      die "unknown argument: $1 (try --help)"
      ;;
  esac
done

if [ -n "$VERSION" ]; then
  printf '%s\n' "$VERSION" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' ||
    die "--version must look like v0.1.0, got: $VERSION"
fi

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) die "unsupported operating system: $(uname -s)" ;;
esac

case "$(uname -m)" in
  arm64 | aarch64) arch=arm64 ;;
  x86_64 | amd64) arch=x64 ;;
  *) die "unsupported architecture: $(uname -m)" ;;
esac

if [ "$DESKTOP" -eq 1 ] && [ "${os}-${arch}" != "darwin-arm64" ]; then
  die "--desktop is available on Apple Silicon macOS (darwin-arm64) only"
fi

asset="keyloom-${os}-${arch}"
case "$asset" in
  keyloom-darwin-arm64 | keyloom-darwin-x64 | keyloom-linux-x64) ;;
  *) die "no keyloom release binary for ${os}-${arch} (available: darwin-arm64, darwin-x64, linux-x64)" ;;
esac

command -v curl >/dev/null 2>&1 || die "curl is required"

if [ -z "$VERSION" ]; then
  latest_url="$(curl -fsSL -o /dev/null -w '%{url_effective}' "${BASE}/latest")" ||
    die "could not find the latest release at ${BASE}/latest"
  VERSION="${latest_url##*/}"
  printf '%s\n' "$VERSION" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' ||
    die "the latest release resolved to an unexpected tag: $VERSION"
fi
release_url="${BASE}/download/${VERSION}"
ver_num="${VERSION#v}"

if command -v sha256sum >/dev/null 2>&1; then
  sha256_of() { sha256sum "$1" | awk '{print $1}'; }
elif command -v shasum >/dev/null 2>&1; then
  sha256_of() { shasum -a 256 "$1" | awk '{print $1}'; }
else
  die "sha256sum or shasum is required to verify the download"
fi

tmp="$(mktemp -d)"
staged=""
kept=""
cleanup() {
  rm -rf "$tmp"
  if [ -n "$kept" ] && [ -d "$kept" ] && [ ! -e "$APP_DIR/keyloom.app" ]; then
    mv "$kept" "$APP_DIR/keyloom.app" || { printf 'install.sh: the previous app is at %s\n' "$kept" >&2; return; }
  fi
  [ -z "$staged" ] || rm -rf "$staged"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fetch() {
  curl -fsSL -o "$2" "$1" || die "download failed: $1"
}

sh_quote() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

fish_quote() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/[\\\\']/\\\\&/g")"
}

print_path_hint() {
  case ":$PATH:" in
    *":$INSTALL_DIR:"*) ;;
    *)
      printf 'add %s to your PATH to run keyloom\n' "$INSTALL_DIR"
      case "$INSTALL_DIR" in
        *[!A-Za-z0-9_./@%+=,-]*) line="export PATH=$(sh_quote "$INSTALL_DIR"):\"\$PATH\"" ;;
        *) line="export PATH=\"$INSTALL_DIR:\$PATH\"" ;;
      esac
      case "${SHELL:-}" in
        */zsh) printf '  printf "%%s\\n" %s >> ~/.zshrc && . ~/.zshrc\n' "$(sh_quote "$line")" ;;
        */fish) printf '  fish_add_path %s\n' "$(fish_quote "$INSTALL_DIR")" ;;
        *) printf '  printf "%%s\\n" %s >> ~/.bashrc && . ~/.bashrc\n' "$(sh_quote "$line")" ;;
      esac
      ;;
  esac
}

if [ "$DESKTOP" -eq 1 ]; then
  command -v ditto >/dev/null 2>&1 || die "ditto is required to extract keyloom.app"
  zip="keyloom-${ver_num}-darwin-arm64.app.zip"
  fetch "${release_url}/${zip}" "$tmp/$zip"
  fetch "${release_url}/${zip}.sha256" "$tmp/${zip}.sha256"
  expected="$(awk 'NR == 1 { print $1 }' "$tmp/${zip}.sha256")"
  [ -n "$expected" ] || die "empty checksum file for ${zip}"
  actual="$(sha256_of "$tmp/$zip")"
  if [ "$actual" != "$expected" ]; then
    die "checksum mismatch for ${zip}: expected ${expected}, got ${actual}. Nothing was installed."
  fi
  mkdir -p "$APP_DIR" "$INSTALL_DIR"
  staged="$(mktemp -d "$APP_DIR/.keyloom-install.XXXXXX")" || die "cannot write to $APP_DIR"
  ditto -x -k "$tmp/$zip" "$staged"
  [ -d "$staged/keyloom.app" ] || die "archive did not contain keyloom.app"
  if [ -d "$APP_DIR/keyloom.app" ]; then
    kept="$staged/previous.app"
    mv "$APP_DIR/keyloom.app" "$kept" || die "could not move the installed keyloom.app aside. It is unchanged."
  fi
  mv "$staged/keyloom.app" "$APP_DIR/keyloom.app" || die "could not install keyloom.app. The previous copy is back in place."
  ln -sf "$APP_DIR/keyloom.app/Contents/MacOS/keyloom" "$INSTALL_DIR/keyloom"
  printf 'installed keyloom %s to %s/keyloom.app and linked %s/keyloom\n' "$VERSION" "$APP_DIR" "$INSTALL_DIR"
  print_path_hint
  printf '\nNext steps:\n'
  printf '  open -a keyloom      open the desktop app\n'
  printf '  keyloom setup        guided first-time setup in the terminal\n'
  exit 0
fi

fetch "${release_url}/${asset}" "$tmp/$asset"
fetch "${release_url}/SHA256SUMS" "$tmp/SHA256SUMS"

expected_lines="$(awk -v name="$asset" '$2 == name { print $1 }' "$tmp/SHA256SUMS")"
expected_count="$(printf '%s' "$expected_lines" | grep -c . || true)"
[ "$expected_count" -eq 1 ] || die "SHA256SUMS has ${expected_count} entries for ${asset}, expected 1"
expected="$expected_lines"
actual="$(sha256_of "$tmp/$asset")"
if [ "$actual" != "$expected" ]; then
  die "checksum mismatch for ${asset}: expected ${expected}, got ${actual}. Nothing was installed."
fi

installed_version="$VERSION"

mkdir -p "$INSTALL_DIR"
dest="${INSTALL_DIR}/keyloom"
cp "$tmp/$asset" "$dest.new"
chmod +x "$dest.new"
mv "$dest.new" "$dest"

printf 'installed keyloom %s to %s\n' "$installed_version" "$dest"
print_path_hint
printf '\nNext steps:\n'
printf '  keyloom setup        guided first-time setup (keyboard, drivers, chat provider)\n'
printf '  keyloom web          open the keyloom editor in your browser\n'
if [ "${os}-${arch}" = "darwin-arm64" ]; then
  printf '  desktop app:         rerun with --desktop, or download the .dmg from %s\n' "$BASE/latest"
fi
