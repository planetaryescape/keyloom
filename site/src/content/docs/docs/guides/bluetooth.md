---
title: Pair a keyboard with a second computer
description: Use Bluetooth profiles on a ZMK keyboard to pair, switch and unpair computers.
sidebar:
  label: Pair over Bluetooth
---

Select an empty profile on the keyboard, then pair from the new computer. This works on the Glove80 and both Cornes.

A ZMK keyboard remembers one computer for each profile. The keyboard chooses which profile is live. Disconnecting it in a computer's Bluetooth settings doesn't free the profile, because the computer reconnects.

## Find the profile keys

Open each layer and look for `BT 1` to `BT 5` and `Unpair`. From the terminal:

```sh
keyloom layout show "My Glove80"
```

keyloom counts from 1. `BT 1` sends ZMK's `&bt BT_SEL 0`.

## Pair

1. Press the key for a profile that no computer uses.
2. On the new computer, open Bluetooth settings and connect to the keyboard. The Keebart Corne appears as `Corne Choc BT`.
3. Type something to check.

The first computer gets no keys while the keyboard is on the new profile. Press that computer's profile key to switch back.

The computer doesn't ask for a code. If you want one, turn on **Pairing passkey** in the config's settings and flash the keyboard.

## If it won't pair

- Another computer may hold the profile. Press a different profile key and try again.
- To free a profile, select it and press `Unpair`. Remove the keyboard from that computer's Bluetooth list before you pair it again.

## Add profile keys

If your layout has none, click a key, choose its tap, and search for `BT 2`. You can also write the change as JSON. This puts profile 2 and `Unpair` on keys 1 and 13 of the layer with the ID `numbers`. Positions count from 0 here. Pick keys you don't use, or the check stops you from losing what they do now:

```sh
cat > bt-keys.json <<'EOF'
[
  {"op":"setBinding","at":{"layerId":"numbers","position":0},
   "binding":{"kind":"native","firmware":"zmk","source":"&bt BT_SEL 1","label":"BT 2"}},
  {"op":"setBinding","at":{"layerId":"numbers","position":12},
   "binding":{"kind":"native","firmware":"zmk","source":"&bt BT_CLR","label":"Unpair"}}
]
EOF
keyloom change check "My Glove80" --ops bt-keys.json
```

The check warns that `Unpair` forgets a computer. That is what it is for. Apply the change, then sync:

```sh
keyloom change propose "My Glove80" --ops bt-keys.json --explain "Bluetooth profile and Unpair keys"
keyloom change apply <change-set-id>
keyloom sync run "My Glove80"
```

Keep `Unpair` away from your thumbs. If it sits under Space on a layer you toggle, you will press it by accident.
