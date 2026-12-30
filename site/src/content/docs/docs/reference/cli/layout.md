---
title: "keyloom layout"
description: "saved layouts"
editUrl: false
sidebar:
  label: "layout"
---

Saved layouts.

```sh
keyloom layout [options] <command>
```

## keyloom layout list

List saved layouts.

```sh
keyloom layout list [options]
```

## keyloom layout recent

The boards on the home wall: the most recently opened, newest first, with the config each opens (at most four).

```sh
keyloom layout recent [options]
```

## keyloom layout upgrade

Read the colours and tap dances a stored layout still holds as Oryx code into the model, as one revision that undoes like any change; changes nothing when there are none.

```sh
keyloom layout upgrade [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

## keyloom layout show

Print every layer as a grid shaped like the keyboard, or the IR with --format json.

```sh
keyloom layout show [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--layer <layer>` | only this layer: its number (counted from 1), its ID (for example, layer-0) or its name |
| `--rev <revision>` | a revision ID instead of the head |

## keyloom layout settings

Print the firmware settings the Settings page offers for a layout: each value in force, its default, whether the layout stores it, and why it is forced. Read only: change a value with a setFirmwareSetting op (`change propose`).

```sh
keyloom layout settings [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--rev <revision>` | a revision ID instead of the head |

## keyloom layout export

Write a layout as a keyloom layout document, which `config new --from import` reads back.

```sh
keyloom layout export [options] [layout]
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name, unless you use --build |

| Option | Description |
|---|---|
| `--build <code>` | export the exact revision for the build code shown in keyboard setup |
| `--out <file>` | the JSON file to write Required. |
| `--rev <revision>` | a revision ID instead of the head |
