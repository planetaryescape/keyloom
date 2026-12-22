---
title: Flash a Glove80 or a Corne
description: Put keyloom's firmware on both halves of a ZMK keyboard once, then let keyloom restart them.
sidebar:
  label: Flash a ZMK board
---

Both halves of a split ZMK keyboard have firmware. You flash each one over USB. The first time, you put each half in its bootloader by hand. After that, keyloom does it.

## Before you start

- Start Docker.
- Have a USB data cable for each half. With one cable, keyloom tells you when to move it.
- Keep your current `.keymap` file.
- On Linux, join the group that owns serial ports (`dialout`, or `uucp` on Arch), then log out and in.

## Flash both halves the first time

1. Open the config and choose **… → Build and flash…**.
2. Wait for the build.
3. When keyloom asks for a half, connect it by USB and put it in its bootloader:

| Keyboard | Right half | Left half |
|---|---|---|
| Glove80 | Switch it off. Hold `I` + `PgDn` and switch it on. | Switch it off. Hold `Magic` + `E` and switch it on. |
| Corne | Double-tap its reset button | Double-tap its reset button |
| Keebart Corne Choc Pro BT | Double-press the reset button on its underside | Double-press the reset button on its underside |

A Glove80 half shows a slowly pulsing red light when it is ready. The half appears on your computer as a drive. keyloom copies the right file to it, and the drive disappears.

:::caution
Let keyloom do the copy. A file for the wrong half stops that half from working until you flash it again.
:::

From the terminal:

```sh
keyloom build "My Glove80"
keyloom flash --layout "My Glove80"
```

## Flash it after that

Connect both halves by USB and choose **Sync now**. keyloom's build includes a small module, `keyloom-zmk`, that restarts a half into its bootloader when keyloom asks over USB.

When that has worked once, you can [turn on auto-sync](/docs/guides/sync/#turn-on-auto-sync).

You can type over Bluetooth as before. Flashing always needs USB. To use the keyboard with a second computer, see [Pair over Bluetooth](/docs/guides/bluetooth/).

## Turn an encoder

The Keebart Corne has two knobs. Select a layer and click a knob to set **Clockwise**, **Counterclockwise** and the press for that layer.

## If a half doesn't come back

- Connect it by its own cable and choose **Try again**.
- If its drive never appears, use a different cable. Many USB cables only charge.
- If only one half types, the other may still be in its bootloader. Flash again.
