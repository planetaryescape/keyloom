---
title: Boards that come with keyloom
description: Import formats, flashing and lights for each keyboard in this release.
sidebar:
  label: Boards
---

List the boards in your copy, including any you [added](/docs/guides/add-a-keyboard/):

```sh
keyloom boards list
```

| Board | ID | Firmware | Keys | Import from | How it is flashed |
|---|---|---|---|---|---|
| ZSA Moonlander, Rev A and B | `zsa/moonlander` | QMK | 72 | Oryx source `.zip` | Zapp. By hand once, then by keyloom. |
| MoErgo Glove80 | `moergo/glove80` | ZMK | 80 | Layout Editor `.keymap` | A drive for each half. By hand once, then by keyloom. |
| Corne (foostan) | `foostan/corne` | ZMK | 42 | ZMK `.keymap` | The same as the Glove80 |
| Keebart Corne Choc Pro BT | `keebart/corne-choc-pro-bt` | ZMK | 46, with two knobs | ZMK `.keymap` | The same as the Glove80 |
| Ploopy A+ trackball | `ploopy/aplus` | QMK | 8, with two knobs | QMK keymap folder | [By hand every time](/docs/guides/flash-ploopy/), through its boot drive |
| MacBook, ANSI layout | `apple/macbook-ansi` | kanata | 77 | Karabiner `karabiner.json` | Nothing to flash |

## Lights

| Board | In keyloom |
|---|---|
| Moonlander | A colour for each key on each layer |
| Keebart Corne | A colour for each key. The order of its LEDs is not yet confirmed on the keyboard. |
| Glove80 | One effect across all keys. Its firmware has no per-key colours. |
| Corne (foostan) | None |
| MacBook | None. macOS controls the backlight. |

## Not yet checked on real hardware

- **Ploopy A+**: the firmware builds, but nobody has recorded a check of the trackball after flashing it with keyloom.
- **Typing lab on Intel Macs and Linux**: tested with simulated keyboards. On an Apple Silicon Mac it has recorded a Moonlander and a Glove80.
- **QMK DFU recipes for boards you add**: tested with stand-in tools.

If you try one of these, [tell the project what happened](https://github.com/planetaryescape/keyloom/tree/main/docs/issues).
