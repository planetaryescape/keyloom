---
title: Write a change file
description: Every operation and key action that keyloom change accepts, with JSON you can copy.
sidebar:
  label: Change operations
---

A change file is a JSON list of operations. keyloom applies them in order, checks the result, and saves all of them or none.

```json
[
  { "op": "renameLayer", "layerId": "layer-1", "name": "Symbols" },
  { "op": "setBinding", "at": { "layerId": "layer-1", "position": 0 }, "binding": { "kind": "key", "code": "ESCAPE" } }
]
```

```sh
keyloom change check "My Moonlander" --ops ops.json
```

`check` saves nothing. To save and apply the file, see [Change keys from a script](/docs/guides/edit-keys/#change-keys-from-a-script).

- **Layer IDs** are in the output of `keyloom layout show "My Moonlander"`. A name isn't an ID.
- **Positions** count from 0 in a file, and from 1 in the editor.
- **A slot** is one key on one layer, such as `{ "layerId": "layer-0", "position": 30 }`.

## Change keys

| `op` | Fields | What it does |
|---|---|---|
| `setBinding` | `at`, `binding` | Put a [key action](#key-actions) on a slot |
| `swapBindings` | `a`, `b` | Swap two slots |
| `swapTaps` | `a`, `b` | Swap what two keys type. Each keeps its hold and timing. |
| `moveBinding` | `from`, `to` | Move an action. What was at `to` is replaced. |
| `copyHold` | `from`, `to` | Copy a hold and its timing. The key at `to` keeps its tap. |
| `setSensorBindings` | `layerId`, `sensorBindings` | Set every knob turn on a layer. `null` goes back to the board's defaults. |

`setSensorBindings` replaces the whole list, in the order the firmware uses. Follow the recipe for the [Keebart Corne](https://github.com/planetaryescape/keyloom/blob/main/docs/encoder-layers.md) or the [Ploopy A+](https://github.com/planetaryescape/keyloom/blob/main/docs/ploopy-aplus-turns.md).

## Change layers

| `op` | Fields | What it does |
|---|---|---|
| `addLayer` | `layer`, `afterLayerId` | Add a layer of transparent keys. `layer` has an `id` and a `name`. |
| `duplicateLayer` | `layerId`, `layer` | Copy a layer to the end of the list |
| `moveLayer` | `layerId`, `afterLayerId` | Put a layer after another one |
| `renameLayer` | `layerId`, `name` | Rename it |
| `removeLayer` | `layerId` | Delete it. Change the keys that lead to it in the same file. |
| `upsertConditionalLayer` | `conditionalLayer` | Turn a layer on while two others are held. Needs `id`, `ifLayerIds` (two) and `thenLayerId`. |
| `removeConditionalLayer` | `conditionalLayerId` | Remove that rule |
| `setLayerStyle` | `layerId`, `shortLabel`, `color` | Set the on-screen label (up to 4 characters) and colour (1 to 6). `null` resets one. |
| `setLayerLighting` | `layerId`, `lighting` | Set the key lights on a board with a light for each key. `null` removes them. |

A light colour is hue, saturation and value, each from 0 to 255. `layer` lights every key, and `keys` overrides single ones:

```json
[{ "op": "setLayerLighting", "layerId": "layer-0", "lighting": { "layer": [131, 220, 150], "keys": { "42": [213, 255, 255] } } }]
```

`setLayerLighting` replaces all the colours on that layer.

## Change macros, tap dances and combos

`upsert` adds an item, or replaces the one with the same `id`.

| `op` | Fields |
|---|---|
| `upsertMacro`, `removeMacro` | `macro`, or `macroId` to remove |
| `upsertTapDance`, `removeTapDance` | `tapDance`, or `tapDanceId` to remove |
| `upsertCombo`, `removeCombo` | `combo`, or `comboId` to remove |

This makes a macro and puts it on a key:

```json
[
  { "op": "upsertMacro", "macro": { "id": "sign-off", "name": "Sign-off", "steps": [
    { "op": "text", "text": "Best wishes" },
    { "op": "tap", "code": "ENTER" }
  ] } },
  { "op": "setBinding", "at": { "layerId": "layer-1", "position": 0 }, "binding": { "kind": "macro", "macroId": "sign-off" } }
]
```

A macro step is `tap`, `press`, `release`, `text` or `waitMs`.

A tap dance has a `tap`, and can have a `hold`, a `doubleTap` and a `tapThenHold`:

```json
[
  { "op": "upsertTapDance", "tapDance": { "id": "esc-caps", "name": "Escape or Caps",
    "tap": { "kind": "key", "code": "ESCAPE" }, "doubleTap": { "kind": "key", "code": "CAPS_LOCK" } } },
  { "op": "setBinding", "at": { "layerId": "layer-0", "position": 0 }, "binding": { "kind": "tapDance", "tapDanceId": "esc-caps" } }
]
```

A combo needs two positions or more, the layers it works on (or `"all"`), and what it sends:

```json
[{ "op": "upsertCombo", "combo": { "id": "x-dot-escape", "name": "X and dot", "positions": [44, 51], "layerIds": ["layer-0"], "output": { "kind": "key", "code": "ESCAPE" } } }]
```

## Change timing and settings

| `op` | Fields | What it does |
|---|---|---|
| `upsertHoldTapProfile` | `profile` | Change the timing that a group of holds shares. Needs `id`, `name`, `firmware` and `options`. |
| `setFirmwareSetting` | `setting` | Set one firmware option for the whole keyboard |
| `removeFirmwareSetting` | `firmware`, `key` | Go back to the firmware's default |

```json
[{ "op": "setFirmwareSetting", "setting": { "firmware": "qmk", "key": "TAPPING_TERM", "value": 220 } }]
```

`keyloom layout settings "My Moonlander"` lists the keys you can set. The check names every hold that the change retunes.

## Drop something on purpose

If a change removes the only key for something, `check` answers with `function_lost` and its name. Put the function on another key, or say that you want to lose it:

```json
{ "op": "dropFunction", "function": "key:F16", "reason": "I never use F16" }
```

Copy the name from the error.

## Key actions

These are the values for `binding`:

| `kind` | Example |
|---|---|
| `key` | `{ "kind": "key", "code": "C", "mods": ["LGUI"] }` |
| `modifier` | `{ "kind": "modifier", "mods": ["LSFT"] }` |
| `holdTap` | `{ "kind": "holdTap", "tap": { "code": "D" }, "hold": { "mods": ["LSFT"] }, "profileId": "home-row-mods" }` |
| `layer` | `{ "kind": "layer", "action": "momentary", "layerId": "layer-2" }` |
| `macro` | `{ "kind": "macro", "macroId": "sign-off" }` |
| `tapDance` | `{ "kind": "tapDance", "tapDanceId": "esc-caps" }` |
| `transparent` | `{ "kind": "transparent" }` uses the key on the layer below |
| `none` | `{ "kind": "none" }` does nothing |
| `native` | `{ "kind": "native", "firmware": "zmk", "source": "&mkp LCLK", "label": "Left click" }` |

- `mods` takes `LCTL`, `LSFT`, `LALT`, `LGUI`, `RCTL`, `RSFT`, `RALT` and `RGUI`. `LGUI` is Command on a Mac.
- A `hold` has either `mods` or a `layerId`.
- A layer `action` is `momentary`, `toggle`, `to` or `oneShot`.
- `native` is firmware code that keyloom doesn't model. keyloom can't check that it does what you mean.

To see the names your layout uses now:

```sh
keyloom --format json layout show "My Moonlander"
```

## Print the full schema

This prints the JSON Schema and sends nothing:

```sh
keyloom live check "My Moonlander" --schema
```
