---
title: "keyloom boards"
description: "board definitions"
editUrl: false
sidebar:
  label: "boards"
---

Board definitions.

```sh
keyloom boards [options] <command>
```

## keyloom boards list

Boards keyloom has definitions for.

```sh
keyloom boards list [options]
```

## keyloom boards show

Physical keys, hands, firmware, build and flash recipe.

```sh
keyloom boards show [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID |

## keyloom boards check

Validate a board definition folder (for contributors).

```sh
keyloom boards check [options] <dir>
```

| Argument | Description |
|---|---|
| `dir` | board folder, such as boards/zsa/moonlander |

| Option | Description |
|---|---|
| `--offline` | don't regenerate geometry from the firmware tree |

## keyloom boards geometry

Generate geometry.json from the pinned firmware tree.

```sh
keyloom boards geometry [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID under ./boards, or a board folder |
