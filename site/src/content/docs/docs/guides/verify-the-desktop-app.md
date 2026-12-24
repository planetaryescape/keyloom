---
title: Verify the desktop app
description: Check the version, signature and contents of the keyloom app on your Mac.
sidebar:
  label: Verify the Mac app
---

Check which version is installed, whether macOS trusts it, and whether it matches the release. These commands read the app and change nothing. The download step needs the [GitHub CLI](https://cli.github.com).

## Read the versions

Keep one terminal open for all the steps:

```sh
app="/Applications/keyloom.app"
version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")"
echo "App: $version"
"$app/Contents/MacOS/keyloom" --version
command -v keyloom && keyloom --version
```

The first two must match. The last line is the CLI on your `PATH`. If `readlink "$(command -v keyloom)"` points into `/Applications/keyloom.app`, it updates with the app. A standalone CLI installed on its own updates separately, so its version can differ.

## Check that macOS trusts it

```sh
codesign --verify --deep --strict --verbose=2 "$app"
spctl --assess --type execute --verbose=2 "$app"
```

Look for `valid on disk`, `accepted` and `source=Notarized Developer ID`. If a check fails, download the app again. Don't turn off Gatekeeper to get past it.

## Compare it with the release

```sh
archive="keyloom-$version-darwin-arm64.app.zip"
work="$(mktemp -d)"
gh release download "v$version" --repo planetaryescape/keyloom \
  --pattern "$archive" --pattern "$archive.sha256" --dir "$work"
(cd "$work" && shasum -a 256 -c "$archive.sha256")
ditto -x -k "$work/$archive" "$work/unpacked"
diff -rq "$app/Contents" "$work/unpacked/keyloom.app/Contents"
```

The checksum line must end in `OK`. The last command prints nothing when the installed app is the same as the release. Releases also publish `keyloom-<version>-darwin-arm64.dmg` and its `.sha256` file, and `.app.zip` is the quickest archive to unpack for `diff -rq`.

Don't compare the CLI inside the app with the one in `SHA256SUMS`. Signing the app changes that file.

## If the app still runs the old version

keyloom keeps running [in the menu bar](/docs/guides/mac-app/) when you close its window. Choose **Quit keyloom** or press `⌘Q`, then open it again. Let a flash finish first. If you started `keyloom serve` in a terminal, the app may be using that server, so stop that one too.
