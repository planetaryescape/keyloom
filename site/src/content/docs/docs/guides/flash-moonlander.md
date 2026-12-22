---
title: Flash a Moonlander
description: Put keyloom's firmware on a Moonlander for the first time, then flash without touching it.
sidebar:
  label: Flash a Moonlander
---

You press the reset button once. After that, keyloom restarts the Moonlander itself.

## Before you start

- Get [Zapp](https://github.com/zsa/zapp), ZSA's flashing tool. **Build and flash…** offers to install it.
- Start Docker.
- Keep the source `.zip` from Oryx, so that you can go back.
- Find a paperclip, unless your layout has a Reset key.
- On Linux, install [ZSA's udev rules](https://github.com/zsa/wally/wiki/Linux-install).

Check the tools:

```sh
keyloom doctor
```

## Flash it the first time

1. Connect the Moonlander by USB.
2. Open the config you want on it, then choose **… → Build and flash…**.
3. If keyloom asks, choose Rev A or Rev B. They need different firmware.
4. Wait for the build. A first build takes longer, because it downloads the firmware source and a build image.
5. When keyloom asks, press the reset button with the paperclip. It is in the small hole on the back of the keyboard. If your layout has a Reset key, press that.
6. Wait. keyloom writes the firmware, and the keyboard restarts.

The header says **On your Moonlander** when the keyboard has confirmed the build.

The same from the terminal. `flash` waits two minutes for the reset button, and `--wait` changes that:

```sh
keyloom build "My Moonlander" --board-rev reva
keyloom flash --layout "My Moonlander" --wait 5
```

Use `--board-rev revb` for a Rev B.

## Flash it after that

Choose **Sync now**. keyloom asks the keyboard to restart, writes the firmware, and checks what came back. When that has worked once, you can [turn on auto-sync](/docs/guides/sync/#turn-on-auto-sync).

On a Mac, the first hands-free flash may need permission. If keyloom asks, allow it in **System Settings → Privacy & Security → Input Monitoring**.

## What keyloom keeps from your Oryx layout

Oryx sometimes writes a feature as C code. keyloom reads the parts it knows, such as colours, combos and tap dances. It keeps the rest as code, marks those keys **Custom**, and builds them back into your firmware.

An older import may still hold colours and tap dances as code. **Update layout** reads them into the editor. The CLI does it with `keyloom layout upgrade "My Moonlander"`.

Changes you make in keyloom don't go back to Oryx. To return to it, flash your layout from Oryx as you did before.
