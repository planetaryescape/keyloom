---
title: Remap a MacBook's built-in keyboard
description: Set up kanata once, so that Apply changes the keys on your MacBook.
sidebar:
  label: Set up a MacBook
---

macOS has no firmware to flash for the built-in keyboard. keyloom writes a config for [kanata](https://github.com/jtroo/kanata), a remapper that runs in the background. You get layers, home-row mods and tap-holds on the laptop itself.

Set it up once, on the Mac you want to remap. It takes your password and two permissions. keyloom remaps the ANSI keyboard, which has a wide Enter key on one row.

## Set up kanata

Import a layout for the MacBook, or start blank. Then open the keyboard's status in the header. It lists what is missing, in this order:

1. **Install kanata.** With Homebrew, choose **Install kanata**. Without it, **Get kanata** downloads the release and checks it.
2. **Install the Karabiner VirtualHID driver.** kanata types through it. Choose **Download the driver** and run the installer. It needs the version that keyloom names.
3. **Start kanata.** Choose **Set up and start kanata**, and enter your password. This puts a copy of kanata where only macOS can change it, and starts it as a background service.
4. **Allow kanata in Privacy & Security.** Turn it on under **Input Monitoring** and under **Accessibility**. Allow the copy in `/Library/Application Support/keyloom`.

From the terminal, `remap doctor` shows the same list and changes nothing. `remap setup` writes a starting config that remaps nothing, then prints the command to run as root:

```sh
keyloom remap doctor
keyloom remap setup
```

## If you use Karabiner-Elements

Two remappers can't share one keyboard. Turn off Karabiner's rules for the built-in keyboard, or copy the entry that keyloom shows you into `karabiner.json`. keyloom never edits that file.

Karabiner-Elements 16 installs a newer driver than kanata 1.12 can use. If `remap doctor` reports the wrong driver, install the version it names.

## Learn the emergency exit

If a layout ever stops you from typing, hold **Left Control + Space + Escape**. kanata stops, and your keyboard types normally.

Try it now, before you need it:

1. With kanata running, hold the three keys. kanata has stopped when a key you remapped types what is printed on it.
2. Choose **I held it and kanata stopped**. From the terminal, run `keyloom remap confirm-exit-chord` once before the chord and once after.
3. Start kanata again. Open the keyboard's status in the header and choose **Restart kanata's service**. Your remapped keys come back.

keyloom turns on auto-apply only after you do this.

## Change keys

Edit and choose **Apply**. keyloom writes `~/Library/Application Support/kanata/keyloom.kbd`, and kanata reloads it. If kanata refuses the config, your keyboard keeps the previous one and keyloom tells you why.

If you wrote a `keyloom.kbd` yourself, keyloom asks before it replaces it, and keeps a copy.

## Turn remapping off

Choose **Disable remapping** in the keyboard's status, or run:

```sh
keyloom remap disable
```

The keyboard types plainly. **Sync now** turns your layout back on.

## What doesn't carry over

- Karabiner rules that depend on the app in front. keyloom leaves these out when it imports, and lists them.
- Key lights. macOS controls the backlight.
- Typing lab recordings. You can still review the saved layout.
