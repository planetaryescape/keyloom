---
title: Add a keyboard keyloom doesn't know
description: Find your QMK or ZMK board in the index, build a definition from it, and submit its design for review.
sidebar:
  label: Add a keyboard
---

Six keyboards come with keyloom, and that list is a starting point. keyloom carries an index of the QMK and ZMK keyboard trees and can build a board definition from it. You don't write any code.

## Add it from the app

1. Plug the keyboard in. If keyloom doesn't know it, a card says **A keyboard keyloom hasn't met** and lists the likely matches.
2. Not listed on the card? Use the card's search box to search QMK and ZMK keyboards by name. Or close the card with **Not now**, then type two or more letters in the main search box to search built-in, QMK, and ZMK keyboards together (or choose **Not listed? Search 3,700+ QMK and ZMK keyboards**).
3. Confirm the keyboard, its home row and, for a ZMK shield, its controller.
4. Put one of your configs on it, import a keymap, or start blank.

Open **Identify your keyboard by its shape** in the keyboard picker to compare designs. For the ZSA Voyager, 76-key ErgoDox EZ or Charybdis 4×6, check the model and controller in the QMK results. Choose `LAYOUT_ergodox` for the pictured ErgoDox EZ.

**Preview only** means you can compare the keys, but Keyloom cannot configure that model. This applies to MacBook ISO and JIS, Dygma Defy and Dygma Raise 2 (ANSI).

Keyloom draws the keys from the firmware and estimates the case when it has no matching design. To make it look like the real thing, [give your agent this prompt and some photos](/docs/guides/draw-your-keyboard/).

## Add it from the terminal

`detect` reads USB. `--search` finds a board that isn't plugged in:

```sh
keyloom keyboard detect --search ferris
```

```text
ID                               NAME                  FIRMWARE  DETAIL
qmk:ferris/0_1                   Ferris the keeb       QMK       ferris/0_1, atmel-dfu
qmk:ferris/sweep                 Ferris sweep          QMK       ferris/sweep, caterina, split
```

Run `add` without a home row to see the rows it found. It stores nothing yet:

```sh
keyloom keyboard add --candidate qmk:ferris/sweep
```

```text
Ferris sweep: 34 keys (layout LAYOUT_split_3x5_2), main block rows from the top:
  row 1: 8 keys
  row 2: 10 keys
  row 3: 10 keys  (keyloom's guess for the home row)
  row 4: 2 keys
```

Confirm the row your fingers rest on, then put a layout on it:

```sh
keyloom keyboard add --candidate qmk:ferris/sweep --home-row 3
keyloom keyboard put "My Moonlander" --on local/ferris-sweep
```

`keyboard put` proposes the keys and changes nothing. Read its report, then run the `keyloom change apply` command it prints.

A ZMK shield also needs `--controller`, such as `--controller nice_nano//zmk`.

## Add it from a layout file

Use this when the index doesn't have your keyboard, or has it without its keys. keyloom reads the key positions from a QMK `info.json` or `keyboard.json`, or from a ZMK physical layout (`.dtsi`, `.overlay` or `.keymap`).

In the app, choose **Use a QMK info.json or ZMK layout file** below the keyboard list and drop the file. From the terminal:

```sh
keyloom keyboard add-file ./info.json
```

The file doesn't say how to build your firmware. You can edit a layout for this board, but keyloom can't build, test or flash it. Write the keymap source, then build it in your own QMK or ZMK repository:

```sh
keyloom generate "My layout" --out ./keymap
```

## Know what works on a new board

| | New QMK board | New ZMK board |
|---|---|---|
| Edit, review and build | Yes | Yes |
| First flash | By hand | By hand |
| Restart without the reset button | No. Only ZSA boards can. | When the board has USB and a UF2 bootloader |

- keyloom can read 29 of the 66 ZMK shields in its index. The others don't say where their keys are.
- The recipes for the `atmel-dfu`, `stm32-dfu` and `caterina` bootloaders are tested with stand-in tools, not on real keyboards. For any other bootloader, keyloom builds the file and you flash it.

Keep the firmware you have now before the first flash.

## Contribute a keyboard design so other people can choose it in Keyloom

If you added a custom keyboard, open **Manage keyboards**. Expand **Contribute this design** under the keyboard. Choose **Download design (ZIP)**. Unzip the file and follow `CONTRIBUTION.md` to submit the design on GitHub. The ZIP includes key positions and excludes your personal layouts. Keyloom uploads nothing.

To prepare the same files from the terminal, run this command for your board. This example uses a Ferris Sweep.

```sh
keyloom keyboard contribute local/ferris-sweep --as david/sweep --out ./sweep-contribution
```

This writes the board folder and a `CONTRIBUTION.md` with the next steps. It leaves out your configs and recordings, and publishes nothing.

To submit the design for review, follow these steps.

1. Clone the [repository](https://github.com/planetaryescape/keyloom) and run `bun install`.
2. Copy the board folder to `boards/<maker>/<keyboard>/`.
3. Run `bun src/cli/main.ts boards check boards/<maker>/<keyboard>`. It must say `ok`.
4. Build it, flash your own keyboard, and type on it.
5. Open a pull request with that one folder.

If you don't own the keyboard, say so in the pull request. It waits until an owner confirms it.

[CONTRIBUTING.md](https://github.com/planetaryescape/keyloom/blob/main/CONTRIBUTING.md) has every field. To have the case drawn from photos, [copy this prompt into your agent](/docs/guides/draw-your-keyboard/).

## Add a bootloader

A board that flashes in a way keyloom doesn't know needs code: a new recipe in `src/firmware/`. The [firmware chapters](https://github.com/planetaryescape/keyloom/tree/main/docs/blueprint) explain how the recipes work. Open a pull request with a note in `docs/issues/` that says what your bootloader needs.

## Remove a keyboard

**Manage keyboards… → Remove from setup…** hides a board and stops syncing. Your configs and history stay, and the firmware isn't touched. **Restore** brings it back with syncing paused.

```sh
keyloom keyboard remove local/ferris-sweep
keyloom keyboard restore local/ferris-sweep
```
