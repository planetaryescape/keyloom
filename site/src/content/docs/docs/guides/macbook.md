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
2. **Install the Karabiner VirtualHID driver.** kanata types through it. Choose **Install driver** and enter your password. keyloom downloads the installer and checks it first. macOS then asks you to allow the extension under **Login Items & Extensions**.
3. **Start kanata.** Choose **Set up and start kanata**, and enter your password. This puts a copy of kanata where only macOS can change it, and starts it as a background service.
4. **Allow kanata in Privacy & Security.** Turn it on under **Input Monitoring** and under **Accessibility**. Allow the copy in `/Library/Application Support/keyloom`.

If your kanata or driver is older than keyloom needs, the list offers **Update kanata** (for Homebrew installs) or **Get kanata 1.13.0** (for installs outside Homebrew) first. keyloom hides the driver update while the selected kanata binary is on 1.12, because driver 8.9.0 does not work with kanata 1.12. Once the selected kanata binary is on 1.13, it offers **Update driver** for Karabiner VirtualHIDDevice 8.9.0. After updating the driver, run **Set up and start kanata** so the background service uses the new kanata copy.

From the terminal, `remap doctor` checks the setup and changes nothing. `remap setup --no-run` writes the plist and starting config without touching installed tools, and `--print-command` prints the raw `sudo` command instead of running it. `remap setup` asks before each install or update, checks that the installed driver matches kanata, and then asks for your password:

```sh
keyloom remap doctor
keyloom remap setup --no-run
keyloom remap setup
```

## If you use Karabiner-Elements

Two remappers can't share one keyboard. Turn off Karabiner's rules for the built-in keyboard, or copy the entry that keyloom shows you into `karabiner.json`. keyloom never edits that file.

Karabiner-Elements 15 and older bring a driver that kanata 1.13 can't use. Update Karabiner-Elements to version 16. If `remap doctor` still reports the wrong driver, install the version it names.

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
