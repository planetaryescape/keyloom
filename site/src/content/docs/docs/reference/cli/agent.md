---
title: "keyloom agent"
description: "saved agent work; inspection never replays it"
editUrl: false
sidebar:
  label: "agent"
---

Saved agent work; inspection never replays it.

```sh
keyloom agent [options] <command>
```

## keyloom agent replan

```sh
keyloom agent replan [options] <layout>
```

| Option | Description |
|---|---|
| `--proposal <id>` |  |
| `--conversation <id>` |  |
| `--turn <id>` |  |
| `--draft` | print an editable request without starting work |
| `--provider <provider>` |  |
| `--json` | print versioned JSON |

## keyloom agent show

```sh
keyloom agent show [options] <id>
```

| Argument | Description |
|---|---|
| `id` | run or request identity |

## keyloom agent cancel

```sh
keyloom agent cancel [options] <id>
```

| Option | Description |
|---|---|
| `--request` | persist Stop for this request identity even before acceptance |

## keyloom agent start

```sh
keyloom agent start [options] <layout> <message>
```

| Option | Description |
|---|---|
| `--request-id <id>` | unique request identity; repeat only with identical input Required. |
| `--conversation <id>` |  |
| `--provider <provider>` |  |

## keyloom agent answer

```sh
keyloom agent answer [options] <run> <question> <text>
```

| Option | Description |
|---|---|
| `--request-id <id>` | unique answer identity Required. |
