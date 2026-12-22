---
title: Flash a Ploopy A+ trackball
description: Start from the factory layout, set the knobs, and copy firmware through the boot drive.
sidebar:
  label: Flash a Ploopy A+
---

You put the trackball in its bootloader by hand each time, because keyloom can't restart it. Nobody has recorded a check of the A+ after a keyloom flash yet, so keep a way back to Ploopy's own firmware.

## Before you start

- Start Docker.
- Have a mouse or a trackpad ready. The trackball stops working while it is in its bootloader.
- If you built your own QMK keymap, keep its folder.

## Start from the factory layout

```sh
keyloom config new "My A+" --blank --board ploopy/aplus
```

keyloom starts it from Ploopy's default keymap. To use your own, import its folder:

```sh
keyloom import --board ploopy/aplus ./my-keymap --name "My A+"
```

## Set the buttons and knobs

1. Open the config and select a layer.
2. Click a button to change it, as you would [any other key](/docs/guides/edit-keys/).
3. Click a knob and set **Turn behavior** to **Custom turns on this layer**.
4. Choose **Clockwise** and **Counterclockwise**, then apply the change.

The press has its own action under the turns. **Factory scrolling and volume** gives that knob Ploopy's own behaviour back. Each knob keeps its choice for each layer.

## Flash it

1. Choose **… → Build and flash…** and wait for the build.
2. Unplug the trackball.
3. Hold the bottom-left button. Use the button, not the knob.
4. Plug the trackball in, and let go when the `RPI-RP2` drive appears.

keyloom copies the firmware to that drive. From the terminal, start the same steps with:

```sh
keyloom build "My A+"
keyloom flash --layout "My A+" --wait 5
```

`--wait 5` gives you five minutes to reach the bootloader.

## See also

- [Set volume on one knob from the command line](https://github.com/planetaryescape/keyloom/blob/main/docs/ploopy-aplus-turns.md)
- [What has been tested on this board](/docs/reference/boards/#not-yet-checked-on-real-hardware)
