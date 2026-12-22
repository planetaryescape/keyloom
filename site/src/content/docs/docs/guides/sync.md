---
title: Keep a keyboard in sync
description: Read the sync status, turn on auto-sync, and put a change on the keyboard yourself.
sidebar:
  label: Sync a keyboard
---

The header always says whether your keyboard runs the layout on screen. Green means it does. If it doesn't, the header has a button that fixes it.

## What Apply does on each kind of keyboard

| Keyboard | After **Apply**, with auto-sync on |
|---|---|
| QMK (Moonlander) | Builds in Docker, restarts the keyboard, writes the firmware with Zapp, and checks that the keyboard came back with the new build |
| ZMK (Glove80, Corne) | Builds in Docker, restarts each half, copies the matching file to its boot drive, and checks both halves |
| MacBook | Writes kanata's config, and kanata reloads it. Nothing is flashed. |

A first build downloads the firmware sources and a build image, so it takes several minutes. Later builds are faster. Your keyboard works while keyloom builds, and stops for a moment while it restarts.

With auto-sync off, **Apply** saves the change, and **Sync now** puts it on the keyboard.

## Turn on auto-sync

Auto-sync is off at first. The Ploopy A+ can't use it, because keyloom can't restart that board. keyloom offers it after it has flashed your keyboard once without your help and seen it come back with the right build. For most boards that means:

1. [Flash a Moonlander](/docs/guides/flash-moonlander/) or [flash a ZMK board](/docs/guides/flash-zmk/) by hand, once.
2. Make a small change and choose **Sync now**. This time keyloom restarts the keyboard itself.
3. Auto-sync turns on. Turn it off or on from the status in the header.

keyloom waits three seconds after your last change, so several quick changes go in one flash.

```sh
keyloom autosync status zsa/moonlander
keyloom autosync pause zsa/moonlander
keyloom autosync resume zsa/moonlander
keyloom autosync off zsa/moonlander
```

`autosync status` says why it is off:

```text
Moonlander: auto-sync is off (not proven yet: it turns on after one flash that keyloom does by itself and verifies)
```

## Read the status

| Status | What it means | What to do |
|---|---|---|
| **On your Glove80** | The keyboard runs the latest change | Nothing |
| **Building…**, **Restarting it…**, **Flashing…**, **Checking it came back…** | A sync is running | Leave the cable in |
| **2 changes not on your Glove80** | The keyboard is behind | **Sync now** |
| **Glove80 not connected** | keyloom can't see it | Plug it in by USB. Bluetooth isn't enough to flash. |
| **Running firmware keyloom didn't build** | Another tool flashed it | **Flash keyloom's build**. keyloom never replaces it by itself. |
| **Needs a hand** | keyloom couldn't finish alone | Follow the line under it, then **Try again** |
| **Firmware written, verification needed** | The write ended, but the keyboard hasn't confirmed the build | Reconnect it by USB, then use the button beside the status |

From the terminal:

```sh
keyloom sync status
```

```text
BOARD           CONFIG ON KEYBOARD  STATE
zsa/moonlander  My Moonlander       not connected
```

## Sync once from the terminal

:::caution
These commands write to your keyboard.
:::

```sh
keyloom sync run "My Moonlander"
```

This builds the config, flashes it and checks it. `sync run` only takes the config that is on the keyboard now. To switch, use `keyloom config use <config>`.

To build and flash as two steps:

```sh
keyloom build "My Moonlander"
keyloom flash --layout "My Moonlander"
```

`build` prints where it put the firmware file, and touches no keyboard.

## If a flash fails

A split keyboard can end up with a new half and an old half. keyloom keeps the last good build and puts the finished half back when it can. If it can't, the status says which half to connect.

If a keyboard doesn't type after a failed flash, it is probably still in its bootloader, waiting for firmware. Choose **Sync now** or **Build and flash…** again.

On Linux, if keyloom can't open the keyboard:

- **ZMK**: add yourself to the group that owns the serial port, then log out and in. It is `dialout` on Debian and Ubuntu, and `uucp` on Arch.
- **Moonlander**: install [ZSA's udev rules](https://github.com/zsa/wally/wiki/Linux-install).
