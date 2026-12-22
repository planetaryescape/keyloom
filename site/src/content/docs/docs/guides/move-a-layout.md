---
title: Move a layout to another board
description: Copy a config between keyboards with different shapes, and see what has no place on the new one.
sidebar:
  label: Move a layout
---

Copy your layout from one keyboard to another and keep your habits. keyloom matches keys by finger and row, not by position number, so home row lands on home row. It works across QMK, ZMK and kanata.

## Copy it

1. Add the new keyboard. Plug it in, or open **Keyboards…** in the **…** menu.
2. Choose **Put one of my configs on it** and pick the config.
3. Read the report, then **Apply**.

From the terminal:

```sh
keyloom keyboard put "My Moonlander" --on foostan/corne --name "Moonlander on Corne"
```

This makes a new config on the Corne and proposes the keys for it. It builds and flashes nothing. To save the keys, run the `keyloom change apply` command it prints.

:::caution
Copying to or from a MacBook has a [known bug](https://github.com/planetaryescape/keyloom/blob/main/docs/issues/macbook-copy-scrambles-number-row.md). The layout arrives with M and N swapped, and some number keys out of order. Check every row before you choose **Apply**.
:::

## Read the report

A Corne has 42 keys and a Moonlander has 72, so some keys have nowhere to go. The report counts them and names each one:

```text
Moonlander -> Corne
156 keys came across on 6 layers, 15 of them nearest-place guesses
  Layer 1: 42 carried, 6 guessed, 30 left off
  Layer 2: 33 carried, 27 left off
112 keys did not come across:
  Esc (left pinky, number row, outer) (Layer 1): the new board has no key in this place
  1 (left pinky, number row, inner) (Layer 1): the new board has no key in this place
8 combos copied
```

- **Carried** keys do the same job under the same finger.
- **Guessed** keys went to the nearest free place. Check these first.
- **Left off** keys have no place on the new board. Put the ones you need on a layer.

If a layer's own key has no place, keyloom also makes a second proposal that gives it one. Choose one of the two.

## What changes with the board

| From | On a board without it |
|---|---|
| Per-key colours | Left out. The Moonlander and the Keebart Corne have them, so a copy between those two keeps them. |
| Firmware code for one maker's board | Translated when keyloom knows what it does. If not, it is left off and listed. |
| Bluetooth keys | Left off on a board with no Bluetooth |
| Hold timings | Taken from the new board's own settings. Tune them there. |

## Copy one thing

With a [model connected](/docs/guides/connect-a-model/), ask for a part of a layout: "Copy the home-row mods from my Glove80." The answer is a proposal on the board you are looking at.
