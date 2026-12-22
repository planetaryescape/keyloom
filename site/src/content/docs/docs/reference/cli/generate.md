---
title: "keyloom generate"
description: "write the firmware source for a layout without building it (QMK keymap files, or ZMK's <name>.keymap and <name>.conf)"
editUrl: false
sidebar:
  label: "generate"
---

Write the firmware source for a layout without building it (QMK keymap files, or ZMK's &lt;name>.keymap and &lt;name>.conf).

```sh
keyloom generate [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--out <dir>` | directory to write the source files into Required. |
| `--rev <revision>` | a revision ID instead of the head |
| `--board-rev <revision>` | board revision, such as reva or revb (QMK boards with several) |
