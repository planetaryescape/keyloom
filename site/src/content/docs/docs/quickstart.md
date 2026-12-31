---
title: Change your first key
description: Import the layout you already use, change one key, and put it on your keyboard.
sidebar:
  label: Change your first key
---

You will import your layout, change one key, and flash it. [Install keyloom](/docs/install/) first.

Nothing reaches your keyboard until the last step.

## 1. Import your layout

Open keyloom:

```sh
keyloom web
```

Choose your keyboard and layout, then **Open editor**. You can edit without setting up build tools or signing in. For layout questions, choose **Set up a model** and [pick a provider and model](/docs/guides/connect-a-model/). Return any time through **More → Keyboards → Review setup**.

In a terminal, `keyloom setup` guides you through the same three steps. Outside an interactive terminal, it prints status and next steps.

Plug in your keyboard over USB. If keyloom recognises the keyboard and this computer has no config for that model, the setup card says **Connected via USB**. If you chose **Not now**, select the keyboard marked **Connected** to reopen setup.

If you remove a keyboard from setup and leave it plugged in, the list still shows **Connected**. Choose **Restore in Keyloom**, then confirm which keyboard to restore. Your saved configs return with sync paused. You can open one without resuming sync.

Steps 2 and 3 show your keyboard and layout. Choose **Change** to return to step 1. You can continue with a saved layout or choose another. Keyloom keeps both.

### Read a Keebart Corne Choc Pro BT

If the Corne runs a supported keyloom build, connect the left half by USB. You can recover the keys for both halves without the original computer.

If this computer already has a layout for the Corne, open **More → Keyboards → Review setup**. Choose **Change**, then select the connected Corne.

1. Choose **Read layout from keyboard**. Typing pauses while the keyboard restarts.
2. If prompted, press the reset button under the left half twice in quick succession. Keep the USB cable connected.
3. Follow the progress bar. When the preview appears, press reset once on the left half to resume typing.
4. Use **Preview layer** to check the keys on each layer. Choose **Save layout** to keep a local copy, then **Open editor**.

The editor shows **Read from keyboard**. You can keep typing without flashing. If you read the same layout again, Keyloom opens your unchanged copy. If you edited that copy, Keyloom keeps your edits and saves the read separately.

If you cancel while typing is paused, press reset once on the left half. The copy omits the right half’s colours, firmware settings, unused definitions and edit history. Check the layout before you flash it.

### Transfer the exact saved layout

If you still have the computer that built the layout, you can use its saved revision.

1. In setup, expand **Get an exact copy from another computer**. Copy the build code. If this computer already has a config for that model, run `keyloom keyboard detect` to check for a code.
2. On the computer that built the layout, open **More → Keyboards → Export by code** in keyloom. Enter the code and choose **Download layout**.
3. Bring the JSON file to this computer. Choose **Import a layout** and drop the file on your keyboard's card.

If there's no code or the original computer no longer has that build, use a saved keyloom export or the original file for your board.

| Keyboard | File to bring |
|---|---|
| Moonlander | In [Oryx](https://configure.zsa.io), **Download source**. Use the `.zip`. |
| Glove80 | In the [MoErgo Layout Editor](https://my.glove80.com), **Export**. Use the `.keymap`. |
| Corne and other ZMK boards | The `.keymap` from the `config` folder of your `zmk-config` repository |
| Ploopy A+ and other QMK boards | `keymap.json`, or a `.zip` of the keymap folder with `keymap.c` in it |
| MacBook | **Read it from this Mac** reads `~/.config/karabiner/karabiner.json`. keyloom doesn't change that file. |

No layout yet? Open **Start a new layout** and choose **Start blank**. keyloom starts from your keyboard's default keymap when it can get one.

If your ZMK config has a `.conf` file with settings in it, import from the terminal. `keyloom import` reads the `.conf` with the same name in the same folder. The browser takes the `.keymap` without the separate `.conf` file.

The same import from the terminal:

```sh
keyloom import --board zsa/moonlander ~/Downloads/oryx-source.zip --name "My Moonlander" --activities none
```

```text
imported "My Moonlander" for zsa/moonlander: 6 layers x 72 keys
bindings: key 194, modifier 19, holdTap 17, layer 12, macro 1, tapDance 2, transparent 164, none 0, native 23
```

`native` counts the bindings keyloom kept as firmware code because it has no editor for them. They still work on the keyboard.

## 2. Look at your keyboard

![The keyloom editor showing a Moonlander, with six layers along the bottom](../../../assets/screens/editor.webp)

Your layers are along the bottom. Press `1` to `9` to switch between them. Press a letter on your keyboard and keyloom shows you where it is.

## 3. Change one key

1. Click a key you don't use much. Its card opens beside it.
2. Press the key you want there. You can also choose the big keycap on the card and search by name.
3. Look at the board. The key turns amber, because the change isn't on your keyboard yet.
4. Press `Enter`, or choose **Apply**.

If the change would leave you with no way to type something, keyloom says so first, and offers to move or drop the old key.

Changed your mind? Press `⌘Z`.

## 4. Put it on the keyboard

**QMK and ZMK boards.** Open the **…** menu and choose **Build and flash…**. keyloom builds the firmware in Docker, then tells you how to put your keyboard in its bootloader.

You do that by hand once, because the firmware on your keyboard isn't keyloom's yet. After that, keyloom restarts the keyboard itself. Follow the steps for your board:

- [Flash a Moonlander](/docs/guides/flash-moonlander/)
- [Flash a Glove80 or a Corne](/docs/guides/flash-zmk/)
- [Flash a Ploopy A+](/docs/guides/flash-ploopy/). You put this one in its bootloader every time.

**MacBook.** There is nothing to flash. [Set up kanata](/docs/guides/macbook/) once, then **Apply** changes the keys.

:::caution[Keep a copy of your current firmware]
The first flash replaces the firmware on your keyboard. Save the export you made in step 1, so that you can go back to your old editor.
:::

## 5. Check it worked

The header turns green and says **On your Moonlander**, with your own board's name. Press the key you changed.

From the terminal:

```sh
keyloom sync status
```

```text
BOARD           CONFIG ON KEYBOARD  STATE
zsa/moonlander  My Moonlander       in sync
```

If the header says something else, find it in [Keep a keyboard in sync](/docs/guides/sync/#read-the-status).

## Next

- [Ask for a change in plain words](/docs/guides/ask/).
- [Turn on auto-sync](/docs/guides/sync/#turn-on-auto-sync), so that **Apply** also flashes.
- [Record two minutes of typing](/docs/guides/typing-lab/), if you use home-row mods.
