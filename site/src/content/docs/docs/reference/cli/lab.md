---
title: "keyloom lab"
description: "the typing lab: record your typing, find what goes wrong with your timings, and try fixes on the recording before you flash anything"
editUrl: false
sidebar:
  label: "lab"
---

The typing lab: record your typing, find what goes wrong with your timings, and try fixes on the recording before you flash anything.

```sh
keyloom lab [options] <command>
```

## keyloom lab passages

The passages the lab can ask you to type, built from this layout's own home row.

```sh
keyloom lab passages [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

## keyloom lab start

Record the connected keyboard while you type a passage; Ctrl-C ends it. Needs a keyboard running a keyloom build.

```sh
keyloom lab start [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--passage <id>` | a passage from `keyloom lab passages` (default: starter) |
| `--text <text>` | type your own text instead |

## keyloom lab analyse

Replay a session through the layout's real firmware logic, say what went wrong per finger, and try other settings on it; suggestions become proposed change sets.

```sh
keyloom lab analyse [options] <session>
```

| Argument | Description |
|---|---|
| `session` | session ID |

| Option | Description |
|---|---|
| `--no-propose` | show suggestions without storing them as change sets |
| `--max-runs <n>` | most emulator runs the settings search may use (default 12) |
| `--show` | print the stored analysis again without running it |

## keyloom lab show

Show what you typed during a recorded session and its prompt passage (local only).

```sh
keyloom lab show [options] <session>
```

| Argument | Description |
|---|---|
| `session` | session ID |

## keyloom lab sessions

List recorded sessions, newest first.

```sh
keyloom lab sessions [options] [layout]
```

| Argument | Description |
|---|---|
| `layout` | only this layout's |

## keyloom lab delete

Delete a session with its recording, what you typed and its analysis (proposals made from it stay until you reject them).

```sh
keyloom lab delete [options] <session>
```

| Argument | Description |
|---|---|
| `session` | session ID |
