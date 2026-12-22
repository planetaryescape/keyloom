---
title: "keyloom sync"
description: "put a layout's head revision on its keyboard, or show where each keyboard stands"
editUrl: false
sidebar:
  label: "sync"
---

Put a layout's head revision on its keyboard, or show where each keyboard stands.

```sh
keyloom sync [options] <command>
```

## keyloom sync run

Sync the config on the keyboard: build the head, flash it hands-free and check the keyboard came back running it (never replaces firmware keyloom didn't build).

```sh
keyloom sync run [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | config (layout) ID or name; it must be the one on its keyboard, `keyloom config use` changes that |

| Option | Description |
|---|---|
| `--wait` | if a sync is already running (the server's), wait for it to end first instead of refusing |

## keyloom sync status

Each board's state: in sync, syncing, behind, needs a hand, not connected, or running firmware keyloom didn't build.

```sh
keyloom sync status [options]
```
