---
title: "keyloom remap"
description: "the MacBook's built-in keyboard through kanata: setup, doctor, disable, and the exit-chord proof"
editUrl: false
sidebar:
  label: "remap"
---

The MacBook's built-in keyboard through kanata: setup, doctor, disable, and the exit-chord proof.

```sh
keyloom remap [options] <command>
```

## keyloom remap setup

Prepare kanata's LaunchDaemon, update kanata/driver if needed, and run administrator setup after confirmation.

```sh
keyloom remap setup [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |
| `-y, --yes` | run recommended updates and administrator setup without prompting |
| `--no-run` | write files only without running updates or administrator setup |
| `--print-command` | print the raw sudo sh -c command instead of running administrator setup |

## keyloom remap doctor

Read-only check of kanata, the driver, the daemon and the port.

```sh
keyloom remap doctor [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |
| `--print-command` | include the raw sudo sh -c command when root setup is needed |

## keyloom remap apply

Write, check and reload one layout now, without the sync engine; --overwrite replaces a keyloom.kbd keyloom didn't write, keeping a copy.

```sh
keyloom remap apply [options] <layout>
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name |

| Option | Description |
|---|---|
| `--overwrite` | replace a keyloom.kbd keyloom didn't write |

## keyloom remap disable

Disable remapping: load the identity map so the built-in keyboard types plainly. No sudo; `keyloom sync <layout>` turns it back on.

```sh
keyloom remap disable [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |

## keyloom remap confirm-exit-chord

Record that you held Left Control + Space + Escape and saw kanata stop; run it once while kanata runs, then again after the chord. Auto-apply can turn on after this.

```sh
keyloom remap confirm-exit-chord [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |
