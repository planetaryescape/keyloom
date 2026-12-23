# Copying a layout to or from the MacBook swaps M and N, and scrambles the number row

Status: fixed in `3ac84642` on `fix/open-issues`, 2026-12-23 (D-753). `keySlots` in `src/boards/key-slots.ts` now computes `colOffset` by rank within each `(hand, finger, row)` group from the finger's home column instead of rounding raw `x` offset against the home-row anchor. Existing ortholinear and column-staggered boards keep identical slots, and MacBook ANSI copies in both directions preserve left-to-right number and bottom rows with unique slots. Covered by `test/boards/correspondence.test.ts` and verified via CLI `keyboard put`.

Found 2026-12-22 on 0.98.0 while making the website's boards. The site shows the stock MacBook layout with home-row mods instead.

## Steps

With the synchronized Oryx fixture imported as `My Moonlander` in a scratch data directory, `$SCRATCH`:

```sh
keyloom --data-dir "$SCRATCH" keyboard put "My Moonlander" --on apple/macbook-ansi --name "ML on Mac"
keyloom --data-dir "$SCRATCH" change apply <the proposal "with its layer keys placed">
keyloom --data-dir "$SCRATCH" layout show "ML on Mac"
```

## What happened

Layer 1 rows on the MacBook:

```
1     Esc     2      3      5      4      6      6      8      9      0      0      -       BSPC
Tab        Z/⌃     X      C      V      B      M      N      ,      .     F12        //r⌃
```

- `M` and `N` are swapped, and `5` and `4` are swapped.
- `Esc` lands between `1` and `2`.
- `7` has no key. The copy report lists it as "every key it could take fits another key better". `6` and `0` each appear twice.

The same layout copies to the Corne and the Glove80 with its letters in order.

## The other direction

The stock MacBook layout copied to the Moonlander, the Corne or the Glove80 also arrives with `M` and `N` swapped. `4` and `5`, and `1` and the backtick, are swapped too, and `/` trades places with right Shift. The website's keyboards start from the Moonlander's own layout for this reason.

## Likely area

The MacBook's rows are staggered and unsplit, so a source key's nearest place can be the neighbour's. The placement that `keyboard put` uses (`src/app/keyboard-put.ts` and what it calls) does not keep keys in left-to-right order within a row. This cause is a guess; nobody has traced it.
