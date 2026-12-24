---
title: Use keyloom from the Mac menu bar
description: Sync, restart, update and read the log without opening the window.
sidebar:
  label: The Mac menu bar
---

The Mac app keeps running in the menu bar after you close its window, so auto-sync keeps working. Click the keyloom icon there. The first line of the menu says where your keyboards stand.

| Choose | To |
|---|---|
| **Sync now** | Put waiting changes on the connected keyboard |
| **Open keyloom** | Open the window again |
| **Restart keyloom** | Restart the server. It finishes any keyboard write first. |
| **Install command-line tool** | Link the app's bundled `keyloom` command into `~/.local/bin/keyloom`. If a regular file already lives there, keyloom renames it to `keyloom.old` instead of overwriting it. An existing symlink is replaced without saving a backup, and its target stays unchanged. Changes to **Command-line tool installed** once linked. |
| **Launch at login** | Open keyloom when you log in. It is off until you choose it. |
| **Quit keyloom** | Stop the app and its server |

**Sync now** writes to your keyboard. It is grey when nothing is waiting.

## Install an update

The app looks for a new version when it starts and every six hours. It never installs one by itself. When there is one, choose **Install** followed by the version number **and restart keyloom**.

To see what you have, compare the two:

```sh
/Applications/keyloom.app/Contents/MacOS/keyloom --version
keyloom --version
```

A CLI linked to the app (with `install.sh --desktop` or **Install command-line tool**) updates with the app. A standalone CLI installed on its own updates separately, so [run the installer again](/docs/install/) to update it.

## Fix an app that won't start

If the server can't start, or keeps stopping, keyloom opens a window with **Try again** and **Show log**. The log is a file you can read yourself:

```sh
tail -n 50 ~/Library/Logs/dev.planetaryescape.keyloom/keyloom.log
```

If the menu says **Restart keyloom (it runs in a terminal)**, the app is using a server you started with `keyloom serve`. Press `Ctrl-C` in that terminal and start it again there.

## See also

- [Verify the desktop app](/docs/guides/verify-the-desktop-app/)
- [Keep a keyboard in sync](/docs/guides/sync/)
