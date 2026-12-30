---
title: Keep configs and go back to versions
description: Hold several layouts for one keyboard, name a version, and return to it.
sidebar:
  label: Configs and versions
---

A **config** is one complete layout. Keep a QWERTY config and a Colemak config for the same keyboard, and choose which one is on it. A **version** is a point in a config's history that you can go back to.

## Make another config

Open the menu beside the config's name and choose **New config…**. Start from a copy of this one, an older version, your keyboard's default keymap, or a file.

```sh
keyloom config new Travel --from "My Moonlander"
keyloom config list
```

```text
ID                              NAME           BOARD           STATUS
lay_01MADKZ7XCFPG2Y8VD2AQC2YDX  Travel         zsa/moonlander
lay_01MADKZ5DBW2AHCC8ZWRR3XR71  My Moonlander  zsa/moonlander  on your Moonlander
```

Editing `Travel` doesn't touch the keyboard. Only the config marked **on your Moonlander** syncs.

## Put a config on the keyboard

Choose **Put on** beside it in the menu. This builds and flashes, so connect the keyboard first. From the terminal:

```sh
keyloom config use Travel
```

## Go back to an earlier version

Every change is in History (`⌥H`). keyloom adds a version by itself when a flash is confirmed on the keyboard.

1. Open History and find the version.
2. Choose **Compare with now** to see the difference on the board.
3. Choose **Go back to this**.

Going back adds a step to the history. Nothing after it is lost, and you can undo it. **Put on keyboard** goes back and flashes in one step.

## Name a version before you experiment

In History, name the point you want to find again. From the terminal, take the revision ID from `version list`:

```sh
keyloom version list "My Moonlander"
keyloom version name "My Moonlander" <revision> "Before the Backspace move"
```

Compare it later, then go back:

```sh
keyloom version compare "My Moonlander" "Before the Backspace move"
keyloom version restore "My Moonlander" "Before the Backspace move"
```

```text
2 keys differ
LAYER    KEY  THEN    NOW
Layer 1  29   BSPC    F12
Layer 1  71   F12/L3  BSPC/L3
```

`restore` changes the saved config. The keyboard changes when it next syncs. With auto-sync on and the app running, that is straight away, if this is the config on your keyboard. For any other config, choose **Put on**.

## Back up a config to a file

```sh
keyloom layout export "My Moonlander" --out my-moonlander.json
keyloom config new "From backup" --from import --board zsa/moonlander my-moonlander.json
```

## Bring the layout running on your keyboard to another computer

For a Keebart Corne Choc Pro BT, you can [read the keys from the left half](/docs/quickstart/#read-a-keebart-corne-choc-pro-bt) without the computer that built the layout. If you already have a Corne layout here, open **More → Keyboards → Review setup**. Choose **Change** and select the connected Corne.

To transfer the saved revision, run `keyloom keyboard detect` with the keyboard connected over USB. If it shows a build code, use it in place of `123456ABCDEF` on the computer that built the layout.

```sh
keyloom layout export --build 123456ABCDEF --out my-layout.json
```

The code selects the revision used for that build, even if you edited the layout later. Copy the file to the new computer and [import the layout](/docs/quickstart/). It starts a new history there.

## Archive or delete

Archive hides a config and keeps its history:

```sh
keyloom config archive Travel
keyloom config restore Travel
```

Delete is permanent, so the command asks for the name twice. keyloom refuses to delete the config that is on the keyboard.

```sh
keyloom config delete Travel Travel
```
