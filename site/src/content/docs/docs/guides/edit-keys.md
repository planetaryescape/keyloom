---
title: Edit keys on the board
description: Change taps, holds, macros, combos and layers from the key itself.
sidebar:
  label: Edit keys
---

Click a key to change it. Everything a key can do is on its card, so you never make a macro somewhere else and come back to assign it.

![The card for the F key, which types F when tapped and is Command when held](../../../../assets/screens/key-card.webp)

## Change what a key does

1. Click the key.
2. Press the replacement on your keyboard. For a key you can't press, choose the letter on the big keycap and search by name.
3. Press `Enter` to apply it.

A key has up to four actions:

| Action | Example |
|---|---|
| Tap | `F` |
| Hold | Command, or a layer |
| Double tap | Caps Word |
| Tap, then hold | A different layer |

Choose a modifier on the card (`⌘` `⌥` `⌃` `⇧`) to use it as the hold. For any other hold, such as a layer, choose the front edge of the big keycap. Choose **+ Double tap** or **+ Tap, then hold** to add one of those. keyloom writes the right firmware for it: a mod-tap or tap dance on QMK, a hold-tap on ZMK.

**Also on Layer 5** and labels like it show where else the same key lives, so you know what you keep if you replace this one.

## Move, swap and copy keys

| To do this | Do this |
|---|---|
| Swap two keys | Drag one onto the other |
| Copy a key | Hold `Option` and drag it |
| Swap across layers | Open the key, press `⌥S`, then click the other key on any layer |
| Copy and paste | `⌘C`, then `⌘V` on another key |
| Change several keys | `Shift`-click each one |

## Make a macro

1. Open the key and choose the slot you want.
2. Choose **Macros** in the picker.
3. Type text, or pick keys one after another. Each pick adds a step.
4. Set a wait on a step if the app you use it in needs time.
5. Choose **Done**, then **Apply**.

The line under the steps reads the macro back to you. Don't put a password in a macro: it is stored as plain text in the config and in the firmware.

## Make a combo

A combo is two or more keys pressed together that send something else.

1. `Shift`-click the keys.
2. Choose **Make a combo**.
3. Pick what it sends, then apply it.

Press `⌥C` to draw every combo on the board.

## Add and arrange layers

Choose **+** at the end of the layer strip to add a layer. The **…** beside it renames, duplicates, moves and deletes one. Give a layer a way in by putting it on a key's hold. keyloom won't let you save a layer that no key reaches.

## Tune a hold

If a key gives you a modifier when you wanted a letter, open its card and tune the timing there. The lab can find the right number for you: [record two minutes of typing](/docs/guides/typing-lab/).

Timing for the whole keyboard is under **… → Settings**. To read it from the terminal:

```sh
keyloom layout settings "My Moonlander"
```

```text
KEY                      NAME                     VALUE    DEFAULT  STORED  NOTE
TAPPING_TERM             Tapping term             200 ms   200 ms   -
PERMISSIVE_HOLD          Permissive hold          on       off      stored
CHORDAL_HOLD             Chordal hold             on       off      stored
```

## Find things

Press `?` in the editor for every shortcut. The useful ones:

| Keys | What they do |
|---|---|
| `1` to `9` | Go to a layer |
| Any letter | Find that key on the board |
| `⌘K` | Ask for a change, or find a command |
| `⌘Z`, `⇧⌘Z` | Undo, redo |
| `⌥H` | History |
| `⌥I` | Show what kind of key each one is |

## Change keys from a script

Write the change as JSON, check it, then apply it. `change check` saves nothing.

```sh
cat > swap.json <<'EOF'
[{"op":"swapTaps","a":{"layerId":"layer-0","position":28},"b":{"layerId":"layer-0","position":70}}]
EOF
keyloom change check "My Moonlander" --ops swap.json
```

```text
ok: the change is valid
changes 2 slots: layer-0:28 layer-0:70
```

```sh
keyloom change propose "My Moonlander" --ops swap.json --explain "Backspace on the left thumb"
keyloom change apply <change-set-id>
```

`propose` prints the ID that `apply` needs. Positions count from 0 in files, and from 1 in the editor. `keyloom layout show "My Moonlander"` prints the layer IDs.

`apply` changes the saved config. If the app is running with auto-sync on for that board, it then flashes the change too.
