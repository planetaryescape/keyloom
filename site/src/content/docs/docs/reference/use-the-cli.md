---
title: Use the CLI
description: Output formats, exit codes, scratch libraries and the check, propose, apply loop.
sidebar:
  label: Use the CLI
---

Everything the app does is also a command. Start with help:

```sh
keyloom --help
keyloom change --help
```

[All commands](/docs/reference/cli/) lists each one with its options. It is generated from the CLI.

## Practise on a scratch library

`--data-dir` keeps a test away from your real layouts. Put it before the command:

```sh
keyloom --data-dir ~/keyloom-test import --board foostan/corne ./corne.keymap --name Test --activities none
keyloom --data-dir ~/keyloom-test layout list
```

:::caution
A scratch library doesn't protect your keyboard. `flash`, `sync run` and `config use` write to whatever keyboard is connected. The `remap` commands write kanata's own folder, wherever `--data-dir` points.
:::

## Choose an output format

You get a table in a terminal and JSON in a pipe. Set it yourself with `--format`:

```sh
keyloom --format json layout list
keyloom --format ids layout list
```

The formats are `table`, `json`, `jsonl` and `ids`. Progress and errors go to standard error, so a pipe gets only the data.

## Change a layout from a script

Write the change as a [list of operations](/docs/reference/change-ops/), then:

```sh
keyloom change check "My Moonlander" --ops ops.json
keyloom change propose "My Moonlander" --ops ops.json --explain "Why"
keyloom change apply <change-set-id>
keyloom undo "My Moonlander"
```

- `check` saves nothing.
- `propose` saves the change set and prints its ID.
- `apply` fails with exit code 5 if the layout changed after you proposed. Propose again.

An invalid change exits with 4 and says which key and why.

## Check exit codes

| Code | Meaning |
|---|---|
| 0 | It worked |
| 1 | A check in `doctor` failed. From any other command, a bug in keyloom. |
| 2 | Wrong usage |
| 3 | Not found |
| 4 | The change isn't valid |
| 5 | The layout changed since your change was made |
| 6 | A tool is missing, such as Docker or Zapp |
| 7 | The build failed |
| 8 | The flash failed or timed out |
| 9 | The model provider returned an error |
| 10 | This keyloom is older than your library, or can't talk to the server that is running |
| 11 | `serve` stopped so that it can restart |

## Let a coding agent use it

The repository has a [skill for agents](https://github.com/planetaryescape/keyloom/blob/main/skills/keyloom/SKILL.md) that teaches the check, propose and apply loop and the rules for touching hardware. `keyloom live` [controls a running app](/docs/guides/control-the-app/). Its replies are JSON.
