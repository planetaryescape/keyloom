# keyloom desktop shell

A Tauri v2 shell around the unchanged `keyloom serve` ([chapter 26](../../docs/blueprint/26-desktop-app.md)). It runs the release `keyloom` binary as a sidecar, shows its page in a window, and mirrors `/api/events` into a menu-bar extra and native notifications. The server words sync and keyboard status; the shell owns desktop concerns such as updates and launch-at-login.

## Build on Linux x86-64

Install Rust, Bun, [Tauri’s Linux dependencies](https://v2.tauri.app/start/prerequisites/#linux) and `xdg-utils`. Run these commands from the repository root for a published version.

```sh
cd desktop/tauri
bun install --frozen-lockfile
KEYLOOM_TAG="v$(bun -p 'require("../../package.json").version')" sh scripts/fetch-sidecar.sh
scripts/build.sh
src-tauri/target/release/keyloom-desktop
```

Keep `keyloom-desktop` and `keyloom` together if you move them. The first opens the window and starts the second as its local server. Linux uses `xdg-open` for external links and the log in the startup error window. After a download, it opens the containing folder. This build has no installer or automatic updates.

## Build on macOS

```sh
bun run scripts/build-binaries.ts --target bun-darwin-arm64     # at the repo root: writes dist/keyloom-darwin-arm64
cd desktop/tauri
sh scripts/fetch-sidecar.sh ../../dist/keyloom-darwin-arm64     # no argument: downloads the latest release's binary
bun install --frozen-lockfile
APPLE_SIGNING_IDENTITY="Developer ID Application: NAME (TEAMID)" agent-work run -- scripts/build.sh
```

The app lands in `src-tauri/target/release/bundle/macos/keyloom.app`. Without `APPLE_SIGNING_IDENTITY` it is unsigned. `bundle.macOS.entitlements` (`Entitlements.plist`) is applied by Tauri to the shell and to the sidecar; the bun binary dies with SIGTRAP under hardened runtime without them. The app's version is the root `package.json` version, passed to Tauri at build time so release-please never edits this folder.

`fetch-sidecar.sh` verifies the selected asset against `SHA256SUMS` before replacing the sidecar. For a local build, keep the builder's `SHA256SUMS` beside the binary. A download or verification failure preserves the previous sidecar and removes staged files. The checksum checks release consistency. It does not establish publisher identity or notarization.

The sidecar embeds the same paired helper as the released CLI. On Apple Silicon, the root builder selects combined native HID/serial ownership with seven capabilities; Intel retains legacy transports and diagnostics-only helper. The shell starts only `serve`; the server lazily owns one helper for device consumers, while doctor owns its short-lived diagnostic child. `fetch-sidecar.sh` copies/downloads the CLI unchanged, and the release workflow uses the published arm64 CLI. Verify the bundled sidecar with `doctor --device-helper-only` against a scratch data directory; Apple Silicon reports "native backend in use". Sign a prebuilt Rust helper with `scripts/sign-device-helper.sh` **before** passing it to the root builder's `--helper` option. The release workflow does this using existing signing/notarisation secrets; Tauri cannot sign executable bytes hidden inside the Bun asset blob. Rust receives no Bun JIT entitlements. Installed signed/notarised helper extraction through the app remains a release check, not a result established by the local CLI test. See [helper build reference](../../native/device-helper/README.md).

The inherited bundle config says macOS 12.0; pinned Bun 1.3.14 documents a 13+ runtime requirement. This is not proof of 12.0 compatibility, and neither minimum OS was tested for this helper slice.

A signed build runs on the Mac that made it without notarisation, because nothing quarantines it. A downloaded copy is refused by Gatekeeper until it is notarised.

The macOS release jobs also sign and notarize the final standalone Bun CLI after compilation, before hashing and upload.
They call `scripts/sign-device-helper.sh --bun-cli` with the existing signing credentials and this desktop's `Entitlements.plist`.
Missing signing or notarization credentials stop CLI publication. A separate step without those credentials scratch-installs and checks the signed pair.
Rust helper signing stays separate and receives no Bun entitlements.
See the [standalone signature issue](../../docs/issues/standalone-macos-cli-signature.md) for historical failures and required release proof.

## The sidecar must match the app

The app and its `keyloom` sidecar are one release. `fetch-sidecar.sh` with no argument downloads the *latest* release, which is not necessarily the version `build.sh` stamps on the app, so for a local build pass the binary you built (above) or set `KEYLOOM_TAG=vX.Y.Z`. The release workflow builds the sidecar from the same commit. The shell passes `--client-protocol <DESKTOP_PROTOCOL>` and a sidecar that speaks another protocol refuses to start; one too old to know the flag fails on the unknown option, and the menu bar shows `keyloom could not start: …`.

**Protocol bump rule.** `DESKTOP_PROTOCOL` (`src/sidecar.rs`) must equal `DESKTOP_PROTOCOL` in `src/api/desktop-protocol.ts`; `test/api/desktop-protocol.test.ts` fails if they differ. Bump both when you change a `serve` flag the shell passes, a stderr marker line it reads, the `menuBar` object in `/api/events` frames, `POST /api/sync` or the `x-keyloom-token` header. That test also pins the `menuBar` shape and fails with a message saying so.

## What the shell does

- Starts `keyloom serve --port <last port or 0> --no-open --exit-on-stdin-close --reuse --client-protocol 1`. The server exits when the shell's pipe closes, so a crashed shell leaves nothing behind. `--reuse` makes the CLI print the address of a server already serving the same data directory and exit; the shell then attaches to that server and never stops it (D-323). If that server speaks another protocol, or predates the check, the CLI exits 10 with `keyloom cannot attach: …`; the shell shows those words in the menu bar and, when the CLI also prints `keyloom can replace it: …`, adds a menu item that re-runs the sidecar with `--replace` instead of `--reuse` (D-454).
- When there is no server to show (it didn't start, or stopped four times in ten minutes), the shell opens a problem window with **Try again** and **Show log** and adds **Try starting keyloom again** to the menu bar (D-507). The window is `ui/problem.html`; it has no IPC, and its buttons are `keyloom-desktop://` links the shell catches. A server the shell started is started again after it exits, after 1 s, 5 s and 15 s.
- The shell logs to `~/Library/Logs/dev.planetaryescape.keyloom/keyloom.log` (its own lines and the server's output, never the URL with its token). **Show log** opens it.
- **Restart keyloom** in the menu bar, and the page's Restart keyloom, post `/api/restart`. The server finishes any keyboard write and exits 11, and the shell starts it again at once without counting a stop (D-521). It is off for a server the shell attached to, which a terminal started.
- The window has no Tauri drag-and-drop handler, so the page gets drops and drags itself (D-521).
- Closing the main window destroys it, which frees its WebKit memory, and opening keyloom again creates a new one (D-739). Other windows hide. The menu-bar extra, the Dock icon and the server stay. Quit (menu bar or Cmd-Q) sends SIGTERM to a server it started and waits up to 30 seconds, so a keyboard write in progress finishes.
- Launch at login is a menu-bar checkbox and is off until it is ticked.
- **Install command-line tool** (`src/cli_link.rs`) symlinks `/Applications/keyloom.app/Contents/MacOS/keyloom` into `~/.local/bin/keyloom`, moving an existing regular file there to `keyloom.old` rather than overwriting it (replacing an existing symlink without a backup while leaving its target untouched), and changes to **Command-line tool installed** once linked (D-750).
- macOS notification permission is deferred until after the first window opens (D-750).
- A link to another site opens in the default browser and the window keeps keyloom; a download goes to Downloads, never over an existing file, and Finder shows it (D-515, `src/external.rs`).

## Notarisation (needs BK)

The release workflow's `build-desktop` job signs when `APPLE_CERT_P12_BASE64`, `APPLE_CERT_PASSWORD` and `APPLE_SIGNING_IDENTITY` exist, and notarises and staples when the signing certificate and either notarization credential set below exist. That desktop step has unsigned and unnotarized fallback branches. After `.app.zip` and updater assets upload, `build-desktop` builds an Apple Silicon drag-to-Applications `.dmg` via `desktop/tauri/scripts/make-dmg.sh` and signs, notarises, and staples it with `scripts/sign-device-helper.sh --dmg` in its own temporary keychain (D-750). The complete release also depends on the Mac CLI jobs, which require signing and notarization credentials. Published v0.80.4 passed both Mac verification jobs. See the [signature history and receipt](../../docs/issues/standalone-macos-cli-signature.md#v0804-passes-both-published-mac-checks).

| Secret | Value |
| --- | --- |
| `APPLE_CERT_P12_BASE64`, `APPLE_CERT_PASSWORD` | the Developer ID Application certificate exported as .p12, base64, and its password |
| `APPLE_SIGNING_IDENTITY` | `Developer ID Application: BHEKANI KHUMALO (WAVMJLFY95)` |
| `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`, `APPLE_API_KEY_P8` | an App Store Connect API key: its id, the issuer id, and the .p8 file's contents |
| or `APPLE_ID`, `APPLE_APP_PASSWORD`, `APPLE_TEAM_ID` | an Apple ID, an app-specific password and `WAVMJLFY95` |

## Auto-update requires an updater key

The updater is compiled in only with the `updater` Cargo feature, so a build without a key cannot try to update. To turn it on:

1. `bunx tauri signer generate -w ~/.tauri/keyloom.key` (keep the private key; losing it strands installed apps).
2. Add the private key as `TAURI_SIGNING_PRIVATE_KEY` (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) and the public key as `TAURI_UPDATER_PUBKEY` in the repo's Actions secrets.

With all of those present the release job builds with `--features updater`, merges `tauri.updater.example.json` with the public key, and uploads `keyloom.app.tar.gz`, its `.sig` and `latest.json`. The app checks at launch and every six hours. When an update is available, it notifies the user and enables an **Install VERSION and restart keyloom** menu-bar action. The update bundle is not downloaded or installed until the user chooses that action; after installation, keyloom restarts through its normal exit path so its owned server is stopped first. If installation fails, the app checks again at once and offers the action again. After a check with nothing to install, or one that failed, the item reads **Check for updates** and checks at once. A newer keyloom that blocks the app's server starts a check straight away.
