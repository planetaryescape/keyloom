# Copying a Moonlander layout to the MacBook swaps M and N, and scrambles the number row

Status: open.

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

## Likely area

The MacBook's rows are staggered and unsplit, so a source key's nearest place can be the neighbour's. The placement that `keyboard put` uses (`src/app/keyboard-put.ts` and what it calls) does not keep keys in left-to-right order within a row. This cause is a guess; nobody has traced it.
