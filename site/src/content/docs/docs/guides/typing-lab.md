---
title: Fix misfires with the typing lab
description: Record a few minutes of typing, see which holds fire by accident, and test a fix on the recording.
sidebar:
  label: Typing lab
---

Home-row mods misfire when you roll from one key to the next faster than the keyboard expects. The lab records your key timings, finds the misfires, and tries other settings on the same recording. You see the result before you flash anything.

You need a QMK or ZMK keyboard that runs a keyloom build. The lab can't record the MacBook's keyboard, because macOS doesn't give keyloom the raw press and release times.

## Record

1. Connect the keyboard by USB.
2. Open **… → Typing lab**.
3. Choose a passage, or choose **Your own text** and paste something you write.
4. Choose **Start listening** and type the way you normally do. Leave your mistakes in.
5. The recording stops when you finish the passage. Choose **Stop** to end it sooner, or press `Esc` to discard it.

:::caution
keyloom records every key on that keyboard while it listens. Don't type a password.
:::

## Read the results

![Typing lab results: the left ring finger made the most errors, and rolls from S to D set off Option](../../../../assets/screens/lab-results.webp)

The first line says which finger is slowest and which makes the most errors. Under it are the findings, in words: "Your S→D rolls overlap by 40 ms. That's when Option fires." The keys involved are marked on the board.

A **misfire** is a key the firmware read wrongly. A **typo** is a key you hit wrongly. Only the first one is a settings problem.

## Try the fix

Choose **Try the fix**. keyloom plays your recording through the real firmware logic with the new setting.

![A fix that raises the tapping term to 240 ms, with misfires going from 9 to 2 and no new ones](../../../../assets/screens/lab-fix.webp)

**Before**, **After**, **Removed** and **New** count the misfires. **New** matters as much as **Removed**: a longer limit can turn a hold you meant into a letter.

Choose **Apply** to keep it.

## See whether it helped

After a few days, record again. When a layout has two recordings that keyloom has read, the results start with a comparison. It shows the misfires and total errors before and now, and whether the layout changed between them.

`keyloom lab analyse <session>` prints the same comparison.

## Check a timing without recording

`emulate` runs your layout's firmware logic on keys you describe. This presses key 33 (`F`, or Command when held), waits 300 ms and taps key 34 (`G`) while 33 is still down. Then it lets go of 33:

```sh
keyloom emulate "My Moonlander" --keys "hold 33 300 then tap 34"
```

```text
   200 ms  LGUI
   340 ms  LGUI + G
   340 ms  LGUI
   360 ms  (nothing down)
text: ""
```

At 200 ms, `F` became Command. The first run for a board builds the emulator in Docker.

## Record from the terminal

```sh
keyloom lab passages "My Moonlander"
keyloom lab start "My Moonlander" --passage home-row-rolls
keyloom lab sessions "My Moonlander"
keyloom lab analyse <session>
```

`Ctrl-C` ends a recording. `analyse` turns a fix that works into a proposed change, which you can apply with `keyloom change apply`.

## Where recordings go

Recordings stay in keyloom's database on your computer. They never go to a model. If you ask about your typing, the model sees the findings and key names, not the text or the recording. Delete one with **Delete recording** or `keyloom lab delete <session>`.
