---
title: Install keyloom
description: Install the CLI and web app on macOS or Linux, or the desktop app on an Apple silicon Mac.
sidebar:
  label: Install
---

Run the installer, then open keyloom in your browser.

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | sh
keyloom web
```

The script downloads the latest release for your machine, checks it against the release's `SHA256SUMS`, and puts `keyloom` in `~/.local/bin`. It works on macOS (Apple silicon and Intel) and Linux x64.

`keyloom web` opens `http://127.0.0.1:4477`. The server runs on your computer. Use `--port` to pick another port and `--no-open` to stay out of the browser.

Check the install:

```sh
keyloom --version
```

If your shell can't find `keyloom`, add `~/.local/bin` to your `PATH`. The installer prints the line to paste.

`keyloom setup` checks your tools and asks before it installs or updates anything. You can skip it and open the app.

## Choose a version or a folder

Pin a release:

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | sh -s -- --version v0.98.0
```

Install to another folder:

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | KEYLOOM_INSTALL_DIR="$HOME/bin" sh
```

## Mac app

The desktop app is for Apple silicon Macs. It is signed and notarized, and it includes its own copy of the server.

Install the app and the CLI inside it with one command. If keyloom is already open, quit it first.

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | sh -s -- --desktop
```

Or install it by hand:

1. Open the [latest release](https://github.com/planetaryescape/keyloom/releases/latest).
2. Download `keyloom-<version>-darwin-arm64.dmg` and the `.sha256` file beside it.
3. Check the download from the folder you saved it in:

   ```sh
   shasum -a 256 -c keyloom-*-darwin-arm64.dmg.sha256
   ```

4. Open it and drag `keyloom.app` to **Applications**.
5. For the `keyloom` command, choose **Install command-line tool** from keyloom's menu in the menu bar.

A CLI linked to the app updates with it. A CLI you installed on its own updates separately. When the app offers an update, installing it restarts the app. To check a copy that is already installed, [verify the desktop app](/docs/guides/verify-the-desktop-app/).

## Windows

The Windows build is an early one. It runs `doctor`, `import`, `layout`, `boards` and `change`. It can't build, flash, sync, record typing or open the web app yet.

```powershell
irm https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.ps1 -OutFile install.ps1
.\install.ps1 -AddToPath
```

The program is unsigned, so SmartScreen may warn you. Leave SmartScreen on.

## Install what your keyboard needs

You can import, edit and review a layout without any of this. You need it to put a layout on a keyboard.

| Keyboard | Needs |
|---|---|
| Any QMK or ZMK board | Docker, to build the firmware: Docker Desktop, OrbStack, Colima or the Linux `docker` service |
| Moonlander | [Zapp](https://github.com/zsa/zapp), ZSA's flashing tool |
| MacBook keyboard | [kanata and its driver](/docs/guides/macbook/) |

**Build and flash…** checks for these and offers to install what is missing. On a Mac with Homebrew, **Install Docker** installs Colima. Without Homebrew, **Get Zapp** downloads Zapp and checks it against a checksum that keyloom carries.

From the terminal:

```sh
keyloom doctor
```

Each line says `ok`, `warn` or `FAIL`, and says what to do about it:

```text
ok    database integrity: ok
ok    docker: running, server 29.9.2
ok    build image: ghcr.io/qmk/qmk_cli is pulled
warn  zapp: not on PATH; install it from https://github.com/zsa/zapp/releases, with ZSA's udev rules, to flash from keyloom
```

These two commands change your machine. The first starts Docker, and the second installs it:

```sh
keyloom doctor --start-docker
keyloom doctor --install-docker
```

## Next

[Import your layout and change your first key](/docs/quickstart/).
