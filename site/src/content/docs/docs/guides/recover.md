---
title: Recover when something fails
description: Fix a failed flash, a lost connection, a wrong layout or a page that stopped updating.
sidebar:
  label: Recover
---

Find what you see below, then use the button beside it.

## The keyboard doesn't type

It is probably still in its bootloader, waiting for firmware. Use another keyboard to choose **Sync now** or **Build and flash…** again.

To put your old firmware back, use the tool you used before keyloom: Oryx for a Moonlander, or your own UF2 files for a ZMK board.

On a MacBook, hold **Left Control + Space + Escape** to stop kanata.

## A change made things worse

Press `⌘Z`, or open History (`⌥H`) and choose **Go back to this** on a version that worked. From the terminal:

```sh
keyloom undo "My Moonlander"
```

Undo changes the saved config. **Sync now** puts it on the keyboard, unless auto-sync already does.

## The build failed

**Build and flash…** shows the reason and the end of the log. Check the tools first:

```sh
keyloom doctor
```

- **Docker isn't running**: `keyloom doctor --start-docker` starts it.
- **Docker's disk is full**: choose **Free Docker's build cache** in the dialog.
- **Docker can't see the folder**: Docker doesn't share keyloom's cache folder. Set `XDG_CACHE_HOME` to a folder under your home directory.

The full log is under `logs/` in keyloom's data directory. A failed build prints its path.

## The page isn't up to date

| You see | Do this |
|---|---|
| **Not showing the latest version** | **Show it**. Your change is saved. |
| A read failed, and keyloom kept your draft | **Try again**. Leave the page open, because a reload can lose the draft. |
| **Can't read the saved reply** | **Resume reply**. This doesn't send the request again. |
| **This config is archived** | **Restore and open** |
| **Restart keyloom** | Wait for any flash to end, then restart |

To read a saved reply from the terminal without running the model again:

```sh
keyloom agent show <run-or-request-id>
```

## The app shows the wrong keyboards

You may have two servers with different libraries. A server started with `--data-dir` reads that folder. The default is `~/.local/share/keyloom`, or `$XDG_DATA_HOME/keyloom` if you set that.

```sh
keyloom layout list
keyloom --data-dir /path/to/other layout list
```

## Report a problem

Run `keyloom doctor` and copy its output. Then open a [pull request with a note in `docs/issues/`](https://github.com/planetaryescape/keyloom/tree/main/docs/issues), where the project keeps its issues. Remove any layout text you want to keep private.
