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

Write the LaunchDaemon file into keyloom's folder and print the one command to run as root, which copies kanata to a root-owned place; keyloom never runs sudo.

```sh
keyloom remap setup [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |

## keyloom remap doctor

Read-only check of kanata, the driver, the daemon and the port; prints the root command when one is needed.

```sh
keyloom remap doctor [options]
```

| Option | Description |
|---|---|
| `--board <board>` | board ID Default: `apple/macbook-ansi`. |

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

Disable remapping: load the identity map so the built-in keyboard types plainly. No sudo; `keyloom sync &lt;layout>` turns it back on.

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
