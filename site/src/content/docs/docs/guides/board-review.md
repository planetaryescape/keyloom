---
title: Review a board
description: See what Board Review found in your layout, preview a fix, and hide what you meant to do.
sidebar:
  label: Board Review
---

Open Board Review from the note beside your config's name. It says **No layout issues found**, or how many hints and suggestions there are. You can also press `⌘K` and choose **Review this config**.

![Board Review beside a Moonlander, with a suggestion about rolling S into D](../../../../assets/screens/board-review.webp)

keyloom runs these checks on your computer when a keyboard connects and after each change. They need no model:

- Layers you can't reach, or can't get back from.
- Letters, Enter, Space, Backspace, Shift or Escape with no key.
- Keys that do nothing.
- Hold timings that a fast roll can trigger.
- An estimate of the work each hand and finger does.

The estimate comes from the layout, not from you. The [typing lab](/docs/guides/typing-lab/) measures you.

## Act on a finding

- **Show it on the board** marks the keys it is about.
- **Preview fix** or **Apply** uses a fix that keyloom has already checked.
- **Plan a repair** opens Ask with the finding filled in.
- **It's on purpose · hide** removes it from the list. **Show hidden** brings it back.

## Run a full review

A full review also asks your [connected model](/docs/guides/connect-a-model/) for suggestions, and can cost money. Choose **Run full review**.

If you connected a model, plugging in a keyboard can start a full review by itself when the config changed since the last one.

## Test real tasks

Choose **Also test typing tasks** to see how your layout handles prose, code, JSON, shell commands or shortcuts. keyloom runs your real firmware in Docker and presses the keys in it. Your keyboard isn't involved.

## Review from the terminal

```sh
keyloom review show "My Moonlander"
```

```text
Local checks of My Moonlander covered 72 keys across 6 layers.
No layout issues found.

Static ergonomics (estimated): left 57.2% / right 42.8%, pinkies 14.2%, same-finger bigrams 6.1%.
```

To look for home-row holds that fire by accident, and preview the fix:

```sh
keyloom review rolls "My Moonlander"
```

`keyloom review show "My Moonlander" --run` runs the full review with your model.
