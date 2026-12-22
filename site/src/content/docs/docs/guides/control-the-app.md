---
title: Control a running app from the terminal
description: Read state, send edits and drive an open window with keyloom live.
sidebar:
  label: Control a running app
---

`keyloom live` talks to the app or `keyloom serve` that is running now. Use it for scripts that have to see the same state as the window in front of you. The other commands open your library directly and work with no server running.

## Start a server on a scratch library

A server with auto-sync on can flash a connected keyboard after an edit. Practise on a separate library:

```sh
keyloom --data-dir ~/keyloom-test import --board foostan/corne ./corne.keymap --name Test --activities none
keyloom --data-dir ~/keyloom-test serve --no-open --port 0
```

Leave it running and open a second terminal. Give each command the same `--data-dir`:

```sh
keyloom --data-dir ~/keyloom-test live layouts
```

To control the Mac app, leave `--data-dir` out.

## Find a command

```sh
keyloom live actions
```

This prints each command as JSON, with its path and what it accepts. `keyloom live --help` lists the same commands with a short description.

A command that takes JSON tells you its fields with `--schema`. That sends nothing:

```sh
keyloom live check Test --schema
```

## Send JSON

Pass a file to `--input`, or `-` to read from a pipe:

```sh
printf '%s\n' '{"expression":"&kp A"}' | keyloom --data-dir ~/keyloom-test live parse-binding Test --input -
```

```text
{"ok":true,"binding":{"kind":"key","code":"A"},"native":false}
```

The expression is firmware code, so a QMK board takes `KC_A` in its place.

If a write loses its reply, look at the state before you send it again. The server may have done the work.

## Watch what happens

```sh
keyloom --data-dir ~/keyloom-test live events
```

This streams sync and layout changes until you press `Ctrl-C`.

## Drive an open window

1. Run `keyloom live windows` and copy a window ID. An empty list means no page is open.
2. Ask that window what it shows:

```sh
printf '%s\n' '{"action":"inspect"}' | keyloom live window <window> --input -
```

3. Use a target number from the reply:

```sh
printf '%s\n' '{"action":"click","target":3}' | keyloom live window <window> --input -
```

`dispatched` in the reply means that the page received the click. Inspect again to see the result, because each inspection numbers the targets afresh.

:::caution
An inspection returns the text on screen, which can include your conversations. A click can apply a change or start a flash, the same as your own.
:::

## See also

- [Every `live` command](/docs/reference/cli/live/)
- [Use the CLI](/docs/reference/use-the-cli/)
