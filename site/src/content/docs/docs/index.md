---
title: Set up keyloom and change your first key
description: Install keyloom, import the layout you use today, and put a change on your keyboard.
sidebar:
  label: Overview
---

keyloom edits the layout on your keyboard. You click a key or describe what you want, look at the change on a drawing of your board, and choose **Apply**. keyloom builds the firmware and flashes it.

One app covers three kinds of keyboard:

- **QMK**, such as the ZSA Moonlander.
- **ZMK**, such as the MoErgo Glove80 and the Corne.
- **The MacBook's built-in keyboard**, through [kanata](https://github.com/jtroo/kanata).

If yours isn't one of these, you can [add it](/docs/guides/add-a-keyboard/).

## Start with these two pages

1. [Install keyloom](/docs/install/) on macOS or Linux.
2. [Change your first key](/docs/quickstart/). Import your layout, change one key and flash it.

## Find a task

| You want to | Read |
|---|---|
| Change a key, a hold, a macro or a layer by hand | [Edit keys](/docs/guides/edit-keys/) |
| Say what you want in plain words | [Ask for a change](/docs/guides/ask/) |
| Stop home-row mods from misfiring | [Use the typing lab](/docs/guides/typing-lab/) |
| Find problems in a layout | [Review a board](/docs/guides/board-review/) |
| Check that a layout can type code or shortcuts | [Test typing tasks](/docs/guides/test-typing-tasks/) |
| Fix a reason keyloom has wrong | [Correct what keyloom remembers](/docs/guides/decisions/) |
| Go back to last week's layout | [Keep configs and versions](/docs/guides/versions/) |
| Use one layout on two keyboards | [Move a layout to another board](/docs/guides/move-a-layout/) |
| Understand a sync status | [Keep a keyboard in sync](/docs/guides/sync/) |
| Sync or restart with the window closed | [Use the Mac menu bar](/docs/guides/mac-app/) |
| Script any of this | [Use the CLI](/docs/reference/use-the-cli/) |

## Know the five words keyloom uses

- **Board**: a keyboard model, such as `zsa/moonlander`.
- **Config**: one complete layout for a board. A board can have several, and one of them is on the keyboard.
- **Layer**: one full set of keys inside a config.
- **Change**: one step in a config's history. **Undo** takes it back.
- **Version**: a point in the history that went onto the keyboard, or that you named.

Amber on a key means the change isn't on the keyboard yet. Green in the header means the keyboard runs what you see.
