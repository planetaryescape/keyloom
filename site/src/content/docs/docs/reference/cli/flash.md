---
title: "keyloom flash"
description: "flash the newest successful build of a layout, or a given build (with zapp, or by copying to a UF2 boot drive per half)"
editUrl: false
sidebar:
  label: "flash"
---

Flash the newest successful build of a layout, or a given build (with zapp, or by copying to a UF2 boot drive per half).

```sh
keyloom flash [options]
```

| Option | Description |
|---|---|
| `--build <build>` | a build ID |
| `--layout <layout>` | flash the newest successful build of this layout |
| `--volumes-root <dir>` | the folder UF2 boot drives appear in (default: /Volumes on macOS, found with lsblk on Linux); boards that flash to UF2 drives only |
| `--reboot-only` | only restart the attached keyboard into its bootloader (it must be running a keyloom build); flashes nothing, and the keyboard stays in the bootloader until it is flashed or unplugged |
| `--board <board>` | with --reboot-only: which board, when more than one is attached |
| `--half <half>` | with --reboot-only and a ZMK --board: left or right; sends a restart request without checking a UF2 drive |
| `--wait <minutes>` | how long to wait for the keyboard to enter its bootloader, 1 to 60 (default 2); for a flash that needs a key or button pressed |
| `--check <flash>` | read which build the keyboard runs now, for a flash that was written but wasn't verified; builds and flashes nothing |
