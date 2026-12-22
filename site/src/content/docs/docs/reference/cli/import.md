---
title: "keyloom import"
description: "import an existing layout; prints the new layout ID and an import report"
editUrl: false
sidebar:
  label: "import"
---

Import an existing layout; prints the new layout ID and an import report.

```sh
keyloom import [options] <file>
```

| Argument | Description |
|---|---|
| `file` | Oryx source zip or its folder (Moonlander), a QMK keymap folder or its keymap.json, a Layout Editor .keymap file (Glove80), a karabiner.json (MacBook; read only), or a keyloom layout export |

| Option | Description |
|---|---|
| `--board <board>` | board ID, such as zsa/moonlander or moergo/glove80 Required. |
| `--name <name>` | layout name (default: taken from the source) |
| `--activities <ids>` | remember comma-separated workload activities for automatic board review (prose,typescript,python,json,shell,shortcuts; none starts without tests; needs Docker when reviewed) |
