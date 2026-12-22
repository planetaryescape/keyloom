---
title: "keyloom autosync"
description: "whether Apply puts the change on a board by itself (turns on after one flash keyloom did by itself and verified)"
editUrl: false
sidebar:
  label: "autosync"
---

Whether Apply puts the change on a board by itself (turns on after one flash keyloom did by itself and verified).

```sh
keyloom autosync [options] <command>
```

## keyloom autosync on

Turn auto-sync on for a board.

```sh
keyloom autosync on [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID, such as zsa/moonlander |

## keyloom autosync off

Turn auto-sync off for a board.

```sh
keyloom autosync off [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID, such as zsa/moonlander |

## keyloom autosync status

Show whether auto-sync is on for a board.

```sh
keyloom autosync status [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID, such as zsa/moonlander |

## keyloom autosync pause

Pause auto-sync for a board.

```sh
keyloom autosync pause [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID, such as zsa/moonlander |

## keyloom autosync resume

Resume a paused auto-sync.

```sh
keyloom autosync resume [options] <board>
```

| Argument | Description |
|---|---|
| `board` | board ID, such as zsa/moonlander |
