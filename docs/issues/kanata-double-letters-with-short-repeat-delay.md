# The MacBook keyboard types double letters when macOS has the shortest repeat delay

With the MacBook layout loaded, BK's built-in keyboard sometimes typed a letter twice during normal typing. A key that is pressed while a tap-hold key waits for its decision stays down in kanata's output until that tap-hold key resolves. kanata also holds back the release of a key that was pressed before the tap-hold key. macOS makes the key repeat from how long the key stays down in the HID report. With "Delay until repeat" at its shortest setting (`InitialKeyRepeat` 15, about 225 ms), the extra time is enough for macOS to type the letter a second time.

## Evidence

On Hume (2026-11-29), `defaults read -g InitialKeyRepeat` returned `15` and `KeyRepeat` returned `2`. These are the shortest delay and the fastest rate. The live `keyloom.kbd` (revision `rev_01M52FZR34CYPTCDEHR2JM38B3`) has `home-row-300` (`tap-hold-tap-keys 0 300`) on S, F, G, H, J, L, Z and `/`. It has Space as `tap-hold-press 0 1000` to `vim-nav`, and eight `defchordsv2` combos. Only one kanata process ran, and Karabiner-Elements was not running, so two remappers were not fighting.

`kanata_simulated_input` was built from `jtroo/kanata` `v1.12.0` (`02242ef`, crate `simulated_input/`). It was run on the live file with `macos-dev-names-include` removed. Physical presses compared with kanata's output:

| Input | Output |
|---|---|
| E alone, 0–90 ms | ↓E at 51, ↑E at 90. E is down for 39 ms (the 51 ms is the `(w e)` combo window) |
| E 0–90, Space 60–150 | ↓E at 51, ↑E at 156. E is down for 105 ms |
| E 0–90, Space 60–300 | ↓E at 51, ↑E at 306. E is down for 255 ms, past the 225 ms delay |
| A 0–90, S 60–150 | ↓A at 1, ↑A at 156. A is down for 155 ms |
| A 0–90, S 60–500 (S becomes Alt) | ↓A at 1, ↑A at 359. A is down for 358 ms |
| E 0–90, Space 60–500 | ↓E at 51, ↑E at 506. E is down for 455 ms |

In each case, the earlier key's release waits until the tap-hold key resolves. For a home-row key, that happens at its release, at the next key press, or at the 300 ms hold timeout. For Space it can wait until 1000 ms.

Upstream reports the same symptom. In [jtroo/kanata#1441](https://github.com/jtroo/kanata/issues/1441), a macOS user got random double letters with kanata, and making "Delay until repeat" one step longer fixed it. [jtroo/kanata#2070](https://github.com/jtroo/kanata/pull/2070) (closed, not merged) described the macOS cause: repeat comes from how long a key stays in the HID report, and no API turns it off. kanata main at `5aa179d` (2026-11-28) has no option that releases the earlier key sooner. The documented `(multi f24 (tap-hold ...))` workaround is for Linux, and #2070 says it doesn't help on macOS.

## Fix

On BK's MacBook layout (`lay_01M52FZR34CYPTCDEHR2JM38B2`), revision `rev_01M8KFPKBJSZPM3QSN4XB360JB` (change set `cs_01M8KFPK3W8C7N91Q56JFA5DF6`, 2026-11-29) adds `require-prior-idle-ms: 150` to `home-row-300` and `space-1000`. kanata writes it as `(require-prior-idle 150)`. A tap-hold key pressed within 150 ms of another key is a tap at once, so nothing waits and the earlier key's release isn't held back. `keyloom remap apply` reloaded and verified it in 3.5 s. The simulator, run on the file kanata now runs:

| Input | Before | After |
|---|---|---|
| E 0–90, Space 60–300 | E down for 255 ms | E down for 39 ms |
| A 0–90, S 60–300 | A down for 305 ms | A down for 111 ms |
| E, Space, T rolled (E 0–90, Space 60–160, T 130–200) | `E T`, the space lost to the vim-nav layer | `E Space T` |
| 500 ms pause, Space held, J tapped | Down | Down |
| 500 ms pause, F held 350 ms, E tapped | Cmd+E | Cmd+E |

The cost: a home-row mod or the Space layer needs a 150 ms pause after typing. QMK's `FLOW_TAP_TERM` is the same rule, at the same default.

`InitialKeyRepeat` was also set from `15` to `25` (about 375 ms) that day, before the layout fix. It is global, so it applies to every keyboard. The layout fix alone covers the cases above.

## Not done

- The doctor doesn't flag a MacBook layout whose tap-hold profiles have no prior idle.
- Not checked by typing on the keyboard. Only the simulator ran, and BK's report will confirm it.

Status: fixed on BK's Mac by `rev_01M8KFPKBJSZPM3QSN4XB360JB`; the docs shipped in `433cf13`. The generator is unchanged; new layouts still get no prior idle unless asked.
