---
title: Test a layout on real tasks
description: Run prose, code and shortcuts through your firmware in Docker, before and after a change.
sidebar:
  label: Test typing tasks
---

Find out whether your layout can type something, and what a change would do to it. keyloom builds your firmware into an emulator and presses the keys there. It needs Docker. It uses no model and no keyboard, and saves nothing.

## Choose a task

```sh
keyloom workload list
```

```text
prose       1 task(s)  us-ansi
typescript  1 task(s)  us-ansi
python      1 task(s)  us-ansi
json        1 task(s)  us-ansi
shell       1 task(s)  us-ansi
shortcuts   3 task(s)  us-ansi
```

These are short samples for a US layout. They can show that a key is missing. They can't tell you how comfortable a layout is.

## Run it

```sh
keyloom workload evaluate "My Moonlander" --builtin prose
```

```text
0/1 tasks verified (0/21 requested outputs)
prose: warning-tainted; 21 keydowns, peak 1 (unverified costs); emulator warnings prevent a correctness claim
prose warning: Oryx's RGB, layer LED and raw HID code is replaced by no-ops. It never changes what keys send.
```

The first run builds the emulator, so it takes longer. The word after the task's name is the result:

| Result | Meaning |
|---|---|
| `verified` | The firmware sent exactly what the task asked for |
| `warning-tainted` | The keys were pressed, but the emulator leaves out part of your firmware. Read the warnings under it. An Oryx layout always gets some. |
| `unsupported` | keyloom found no way to type it with direct keys, modifiers and one held layer. A longer route may exist. |
| `output-mismatch` | The firmware sent something else |
| `execution-error` | The build or the run failed |

`keydowns` counts key presses, and `peak` is the most keys held at once.

## Compare a change before you make it

Put the change in a [change file](/docs/reference/change-ops/) and pass it to `compare`:

```sh
keyloom workload compare "My Moonlander" --builtin prose --ops swap.json
```

It runs the task on the layout you have and on the changed one. The last line gives the verdict: `verified-improvement`, `equivalent`, `tradeoff` or `regression`. It says `inconclusive` unless every task is verified both times.

## Test your own text

Save a suite as `tasks.json`:

```json
{
  "schemaVersion": 1,
  "id": "mine",
  "host": "us-ansi",
  "tasks": [
    { "id": "letters", "kind": "text", "text": "see" },
    { "id": "copy", "kind": "hid", "strokes": [{ "key": "C", "mods": ["LCTL"] }] }
  ]
}
```

```sh
keyloom workload evaluate "My Moonlander" --suite tasks.json
```

A `text` task is something to type. A `hid` task is exact keys, such as a shortcut.

## See also

- [Check one hold or roll with `emulate`](/docs/guides/typing-lab/#check-a-timing-without-recording)
- [Run these tests in a Board Review](/docs/guides/board-review/#test-real-tasks)
- [All `workload` options](/docs/reference/cli/workload/)
