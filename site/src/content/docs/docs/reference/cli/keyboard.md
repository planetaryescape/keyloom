---
title: "keyloom keyboard"
description: "keyboards on USB: detect one, build a board for one keyloom has not seen, put a config on it"
editUrl: false
sidebar:
  label: "keyboard"
---

Keyboards on USB: detect one, build a board for one keyloom has not seen, put a config on it.

```sh
keyloom keyboard [options] <command>
```

## keyloom keyboard read

Read a Keebart Corne layout from its left boot drive without flashing.

```sh
keyloom keyboard read [options] <code>
```

| Argument | Description |
|---|---|
| `code` | build code from keyboard detect |

| Option | Description |
|---|---|
| `--restart` | restart the connected left half first, which pauses typing |
| `--save` | save the layout locally or open the same unedited copy |

## keyloom keyboard list

Your keyboard collection, including removed keyboards that can be restored.

```sh
keyloom keyboard list [options]
```

## keyloom keyboard remove

Stop managing a keyboard; keep every config and history; never flash.

```sh
keyloom keyboard remove [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID from keyboard list |

## keyloom keyboard restore

Bring back a removed keyboard, with sync paused.

```sh
keyloom keyboard restore [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID from keyboard list |

## keyloom keyboard contribute

Prepare a board-only contribution folder and modelling instructions; publishes nothing.

```sh
keyloom keyboard contribute [options] <board>
```

| Argument | Description |
|---|---|
| `board` | the board ID to package |

| Option | Description |
|---|---|
| `--out <directory>` | a new output directory; existing directories are never overwritten Required. |
| `--as <maker/keyboard>` | the upstream board ID, instead of its local ID |

## keyloom keyboard detect

The QMK and ZMK keyboards on USB, and for each the board keyloom has or the candidates it could be; reads USB only.

```sh
keyloom keyboard detect [options]
```

| Option | Description |
|---|---|
| `--search <text>` | instead of USB, list keyboards whose name contains this (for one USB could not name) |

## keyloom keyboard add-file

Derive and store a custom board from a local QMK info.json/keyboard.json or ZMK physical layout (.dtsi/.overlay/.keymap) file.

```sh
keyloom keyboard add-file [options] <file>
```

| Argument | Description |
|---|---|
| `file` | path to the local QMK JSON or ZMK devicetree file |

| Option | Description |
|---|---|
| `--name <name>` | custom display name for the board |
| `--home-row <n>` | which row is the home row, counting from the top row of the main block (1 is the top) |
| `--layout <name>` | the layout to use when the file defines several: a QMK layout macro or a ZMK layout's label |
| `--force` | replace an existing local board of the same ID |

## keyloom keyboard add

Derive a board for a keyboard you have confirmed, check it as `boards check` does, and store it in your data directory.

```sh
keyloom keyboard add [options]
```

| Option | Description |
|---|---|
| `--candidate <id>` | the keyboard, from `keyboard detect` (qmk:crkbd/rev1, zmk:corne) Required. |
| `--home-row <n>` | which row is the home row, counting from the top row of the main block (1 is the top) |
| `--layout <name>` | QMK: the layout macro, when the keyboard has several |
| `--controller <id>` | ZMK: the controller board a shield runs on, such as nice_nano//zmk |
| `--force` | replace a board of the same id that was derived before |

## keyloom keyboard put

Map a layout onto a board and propose it on a new config there; nothing is applied, built or flashed.

```sh
keyloom keyboard put [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | the layout (config) to copy, by ID or name |

| Option | Description |
|---|---|
| `--on <board>` | the board to put it on, such as local/corne Required. |
| `--name <name>` | the new config's name (default: &lt;layout> on &lt;board>) |
| `--placements <pairs...>` | layer key placements, as source=target (e.g. 4=10 5=11) |
| `--layers <layers...>` | source layers to carry (default: all non-test layers) |
| `--activities <ids>` | remember comma-separated workload activities for the new config (prose,typescript,python,json,shell,shortcuts; none starts without tests) |
