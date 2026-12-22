---
title: Get your keyboard drawn properly
description: Copy a prompt into your coding agent, give it photos, and it draws your keyboard and opens a pull request.
sidebar:
  label: Draw it from photos
---

Copy the prompt below into your coding agent and give it a few photos. It draws your keyboard to match the real one and offers it to keyloom as a pull request.

## What you get without it

Plug in a QMK or ZMK keyboard and keyloom reads its layout from the firmware and draws it. This is a Moonlander drawn that way. The keys are all there, but keyloom has to guess the case:

![A Moonlander drawn only from its firmware: every key is there, on two plain rectangles, with the thumb keys in a straight row](../../../../assets/screens/drawn-by-keyloom.webp)

This is the same Moonlander drawn from photos:

![The same Moonlander drawn from photos: shaped halves, tilted thumb clusters, red thumb keys and folding legs](../../../../assets/screens/drawn-from-photos.webp)

The photos only change how it looks. Editing, building and flashing work the same either way.

## Before you start

You need:

- A coding agent that can run commands on your computer and look at pictures, such as Claude Code, Codex or Cursor.
- [git](https://git-scm.com), [bun](https://bun.sh) and a GitHub account. With the [GitHub CLI](https://cli.github.com) signed in, your agent can open the pull request for you.
- Three photos of your keyboard:
  1. From straight above, with the whole keyboard in the picture. Your agent traces this one, so hold the camera level.
  2. From an angle, to show how thick the case is.
  3. Close up, of anything unusual: thumb keys, a knob, a screen, a trackball.

## Copy the prompt

```text wrap
Draw my keyboard for keyloom and offer it as a pull request.

keyloom (https://github.com/planetaryescape/keyloom) is a keyboard configurator. It can draw my QMK or ZMK keyboard from its firmware, but it guesses the case. I want it to look like the real one.

1. Ask me for the keyboard's name and maker, whether it runs QMK or ZMK, whether I own it, and my photos: one from straight above, one from an angle, and close-ups of anything unusual. Wait for the photos before you draw.
2. Clone the repository and run `bun install`. Read CONTRIBUTING.md and .claude/skills/add-keyboard/SKILL.md, then follow that skill from start to finish. It is plain Markdown, so it works for any agent.
3. Look in boards/ first. If my keyboard is already there, show me how it looks now and ask me what to do.
4. Use a new, empty --data-dir for every keyloom command, so you never touch my own layouts. Never flash my keyboard unless I say yes in this conversation.
5. Trace the case from the straight-down photo. Don't edit geometry.json, which comes from the firmware. Don't draw a part you can't see in a photo. Ask me for another photo instead.
6. Open the result in a browser, put a screenshot next to my photo, and show me both. Tell me what still doesn't match. Keep going until I say it looks right.
7. Run `bun src/cli/main.ts boards check boards/<maker>/<keyboard>` and the tests the skill names. Fix anything that fails.
8. Change only boards/<maker>/<keyboard>/. Show me the title, description and screenshots of the pull request, and wait for my yes before you open it. Say what you tested and what you didn't, including whether I flashed it. Ask me before you put my own photos in it, because the pull request is public.
```

Your agent asks for the photos first. After that, compare each version with the keyboard on your desk and tell it what's wrong, for example "the thumb keys tilt more than that" or "there's a gap above the number row".

:::note[Your agent may charge you]
The prompt runs in your own agent, on your own account. keyloom doesn't see your photos or the conversation.
:::

## What happens to the pull request

It holds one folder of data for your keyboard, and no code. If nobody has flashed that keyboard with keyloom yet, the pull request waits until an owner has. If that's you, the skill explains how to build and flash, and your agent asks before it does.

Once it's merged, your keyboard ships with the next release of keyloom, drawn that way for everyone who has one.

To do it by hand, follow [CONTRIBUTING.md](https://github.com/planetaryescape/keyloom/blob/main/CONTRIBUTING.md).
