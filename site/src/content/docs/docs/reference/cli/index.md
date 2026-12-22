---
title: "All commands"
description: "Every keyloom command, generated from the CLI itself."
editUrl: false
sidebar:
  label: All commands
  order: 0
---

Run `keyloom <command> --help` to see the same text in your terminal. For output formats, exit codes and scratch libraries, read [Use the CLI](/docs/reference/use-the-cli/).

| Command | What it does |
|---|---|
| [`live`](/docs/reference/cli/live/) | Control the desktop app or keyloom serve in this data directory (JSON or event stream). |
| [`import`](/docs/reference/cli/import/) | Import an existing layout; prints the new layout ID and an import report. |
| [`layout`](/docs/reference/cli/layout/) | Saved layouts. |
| [`boards`](/docs/reference/cli/boards/) | Board definitions. |
| [`change`](/docs/reference/cli/change/) | Check, propose and apply changes to a layout. |
| [`undo`](/docs/reference/cli/undo/) | Undo the head revision as a new revision; prints the new revision ID. Exits 5 if --rev is not the head. |
| [`agent`](/docs/reference/cli/agent/) | Saved agent work; inspection never replays it. |
| [`chat`](/docs/reference/cli/chat/) | Talk to the agent about a layout; streams its reply and prints any proposals. Choose a model with keyloom provider use. |
| [`conversations`](/docs/reference/cli/conversations/) | Agent conversations about a layout. |
| [`review`](/docs/reference/cli/review/) | What keyloom found in a config: problems, suggestions and hints. --run looks again now, with the agent. |
| [`provider`](/docs/reference/cli/provider/) | Show and switch the model provider (anthropic, openrouter, codex, openai). |
| [`decisions`](/docs/reference/cli/decisions/) | What keyloom remembers about why keys are where they are, and what matters to you. |
| [`serve`](/docs/reference/cli/serve/) | Start the local web app and open it in the browser. |
| [`generate`](/docs/reference/cli/generate/) | Write the firmware source for a layout without building it (QMK keymap files, or ZMK's &lt;name>.keymap and &lt;name>.conf). |
| [`build`](/docs/reference/cli/build/) | Generate and build; prints the build ID and artifact path. |
| [`flash`](/docs/reference/cli/flash/) | Flash the newest successful build of a layout, or a given build (with zapp, or by copying to a UF2 boot drive per half). |
| [`sync`](/docs/reference/cli/sync/) | Put a layout's head revision on its keyboard, or show where each keyboard stands. |
| [`autosync`](/docs/reference/cli/autosync/) | Whether Apply puts the change on a board by itself (turns on after one flash keyloom did by itself and verified). |
| [`config`](/docs/reference/cli/config/) | Configs: the layouts you keep for a board, and which one is on its keyboard. |
| [`version`](/docs/reference/cli/version/) | A config's versions: what went on the keyboard and when, naming them, going back and comparing. |
| [`remap`](/docs/reference/cli/remap/) | The MacBook's built-in keyboard through kanata: setup, doctor, disable, and the exit-chord proof. |
| [`setup`](/docs/reference/cli/setup/) | Guided first-time setup: choose a keyboard, update tools, connect a model, and get ready to edit. |
| [`keyboard`](/docs/reference/cli/keyboard/) | Keyboards on USB: detect one, build a board for one keyloom has not seen, put a config on it. |
| [`emulate`](/docs/reference/cli/emulate/) | Run the real firmware logic on this machine and print what the keyboard would send for a sequence of key presses. |
| [`workload`](/docs/reference/cli/workload/) | Deterministic local workload checks through real firmware; no AI, hardware, apply or sync. |
| [`lab`](/docs/reference/cli/lab/) | The typing lab: record your typing, find what goes wrong with your timings, and try fixes on the recording before you flash anything. |
| [`doctor`](/docs/reference/cli/doctor/) | Check the database, device helper, model credential and firmware toolchain. |

## Global options

Put these before the command: `keyloom --format json layout list`.

| Option | Description |
|---|---|
| `-V, --version` | print the keyloom version |
| `--format <format>` | output format (default: table on a TTY, json otherwise) One of `table`, `json`, `jsonl`, `ids`. |
| `--data-dir <path>` | use this directory instead of $XDG_DATA_HOME/keyloom |
| `--quiet` | print only what was asked for |
| `--verbose` | print where data is read from |
| `-h, --help` | display help for command |
