---
title: "keyloom config"
description: "configs: the layouts you keep for a board, and which one is on its keyboard"
editUrl: false
sidebar:
  label: "config"
---

Configs: the layouts you keep for a board, and which one is on its keyboard.

```sh
keyloom config [options] <command>
```

## keyloom config list

A board's configs, newest edited first, marking the one on the keyboard.

```sh
keyloom config list [options]
```

| Option | Description |
|---|---|
| `--board <board>` | only this board, such as zsa/moonlander |
| `--archived` | include archived configs |

## keyloom config new

Make a config: a copy of one (its head, a revision or a version), a blank one, or one from an exported file; it is not put on the keyboard.

```sh
keyloom config new [options] <name> [file]
```

| Argument | Description |
|---|---|
| `name` | the new config's name |
| `file` | with --from import: the Oryx zip or folder, QMK keymap folder, ZMK .keymap, Karabiner json, or keyloom layout export to read |

| Option | Description |
|---|---|
| `--from <config>` | copy this config (ID or name), or `import` to read a file (needs --board and the file) |
| `--rev <revision>` | copy this revision of --from instead of its head |
| `--from-version <version>` | copy the revision this version of --from names (ID or name) |
| `--blank` | start from the board's firmware default keymap where keyloom can get one, else an empty Base layer; needs --board |
| `--board <board>` | the board for --blank or --from import |

## keyloom config rename

Rename a config.

```sh
keyloom config rename [options] <config> <name>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |
| `name` | the new name |

## keyloom config archive

Hide a config but keep it (not the one on the keyboard); `restore` brings it back.

```sh
keyloom config archive [options] <config>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |

## keyloom config restore

Bring an archived config back.

```sh
keyloom config restore [options] <config>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |

## keyloom config delete

Delete a config and its history for good; type its name again to confirm. Refuses the one on the keyboard.

```sh
keyloom config delete [options] <config> <name>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |
| `name` | the config's name, typed again |

## keyloom config use

Put a config on its board's keyboard: makes it the one on the keyboard, then syncs it once (same checks and exit codes as `keyloom sync`).

```sh
keyloom config use [options] <config>
```

| Argument | Description |
|---|---|
| `config` | config ID or name |

| Option | Description |
|---|---|
| `--wait` | if a sync is already running (the server's), wait for it to end first instead of refusing |
