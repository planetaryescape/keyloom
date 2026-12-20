# A typed replacement updated one key on all four keyboards

When a key has two jobs, the card shows both. In the MacBook sample, P replaces the tap on D and the same finger still holds Command. Compare the [old card](before-macbook-d1440-remap-open.webp) with the [new card](macbook-d1440-remap-open.webp).

## Move and Drop both fit above the save bar

At 390 × 844, the footer [covered the choices](before-macbook-l390-remap-draft.webp) on the MacBook. [Both choices now fit](macbook-l390-remap-draft.webp). **Move D first** gives D another home when you pick a destination. **Drop D** marks the action for removal. You still choose whether to save.

On 20 December 2026, I compared the installed [0.90.0](https://github.com/planetaryescape/keyloom/tree/5312aa6b6f9a848819e6bd1e7de6a106feee92e0) with a compiled Apple Silicon build from `dd4fdc90`. I used the same four sample layouts with automatic sync off. The screenshots and save checks use Chromium. Phone sizes use a browser viewport. I made no changes to a physical keyboard.

| Layout | Light, 1440 × 900 | Dark, 1440 × 900 | Light, 390 × 844 | Dark, 390 × 844 |
| --- | --- | --- | --- | --- |
| Corne | [Swap Q and R](corne-l1440-swap-draft.webp) | [D sends P](corne-d1440-remap-draft.webp) | [D sends P](corne-l390-remap-draft.webp) | [Swap Q and R](corne-d390-swap-draft.webp) |
| Glove80 | [Swap Q and R](glove80-l1440-swap-draft.webp) | [D sends P](glove80-d1440-remap-draft.webp) | [D sends P](glove80-l390-remap-draft.webp) | [Swap Q and R](glove80-d390-swap-draft.webp) |
| MacBook | [Swap Q and R](macbook-l1440-swap-draft.webp) | [D sends P](macbook-d1440-remap-draft.webp) | [D sends P](macbook-l390-remap-draft.webp) | [Swap Q and R](macbook-d390-swap-draft.webp) |
| Moonlander | [Swap Q and R](moonlander-l1440-swap-draft.webp) | [D sends P](moonlander-d1440-remap-draft.webp) | [D sends P](moonlander-l390-remap-draft.webp) | [Swap Q and R](moonlander-d390-swap-draft.webp) |

- All 16 saves changed exactly the intended bindings. I checked the saved layout against its original after each Undo. All 16 matched, including the Moonlander where the database used a literal Shift symbol in place of its Unicode escape.
- Where a key would disappear, all 24 Move and Drop buttons cleared the footer. Each button received a hit at its centre. At phone size each was 44 px tall. The Moonlander already had another way to type those letters.
- From the board picker I used Tab and Enter to open the MacBook, arrow keys to reach D, Enter to open it and P to change its tap. Tab reached **Move D first** and **Drop D**. Enter on Drop returned focus to the card. Another Enter saved. Ctrl+Z restored the layout. The old card lost focus at Drop.
- On each board I moved from Q to W with the arrow keys, opened W with Enter and returned to W with Escape. I dragged Q towards W, held Option to copy, released it to swap and pressed Escape. Shift-click then selected both keys. None of these checks wrote a change.
- Compare the swap on [a split keyboard](corne-d390-swap-preview.webp) and [a laptop](macbook-l1440-swap-preview.webp). The [saved swap](macbook-l1440-swap-saved.webp) and [saved tap](macbook-l390-remap-saved.webp) each keep Undo in the card.

## The light leaves the other keys readable

I selected D on the MacBook and checked P, 396 px away. I calculated the contrast from the computed foreground and the two ends of the key face gradient. For 0.90.0 I included the full tint at that distance. The new light sits behind the keys. The ratios below give the lower value for each pair of gradient stops.

| Contrast | 0.90.0 | Updated |
| --- | ---: | ---: |
| P in light mode | 2.21 to 1 | 11.85 to 1 |
| P in dark mode | 3.11 to 1 | 11.85 to 1 |
| Selected rim against the key face in light mode | 1.06 to 1 | 11.85 to 1 |
| Selected rim against the key face in dark mode | 13.08 to 1 | 11.85 to 1 |

Review caught a separate problem in the first build. Shift-click put a light check on a light badge, about 1 to 1 in light mode. At `0149207f`, the check uses the key colour. On Q and W the SVG strokes against the badge measured 13.67 to 1 in light mode and 13.96 to 1 in dark mode. See the desktop in [light](multi-post-light.webp) and [dark](multi-post-dark.webp) and the phone in [light](multi-phone-light.webp) and [dark](multi-phone-dark.webp).

## Editing D no longer updates the whole keyboard

I used a 1440 × 900 viewport, reduced motion and the same sample data. I alternated which build went first. I opened D and pressed the 18 letters in `ptafqxjkzmcbnuelwv` one at a time in light mode. For selection in dark mode I cycled through `QWERTASDFGVCXZ`, warmed up with three clicks and measured 24 more. All 72 replacements and 96 selections agreed with the card in each build.

The table compares 0.90.0 with `c2cb30b0`, before the final change to the order of the warning and buttons. An update here means the React properties attached to a key's button changed between samples. For selection, I excluded the previous and new selection. Some keys also show their combo partners. The timing column uses the change in Chromium's `RecalcStyleDuration` counter divided by 18.

| Keyboard | Updated buttons per replacement | Other buttons per selection, median | Style calculation per replacement |
| --- | ---: | ---: | ---: |
| Corne | 42 → 1 | 40 → 0 | 1.55 → 0.32 ms |
| Glove80 | 80 → 1 | 78 → 0 | 2.38 → 0.38 ms |
| MacBook | 77 → 1 | 75 → 0 | 0.63 → 0.34 ms |
| Moonlander | 72 → 1 | 70 → 1 | 9.82 → 0.52 ms |

On the final build I traced one more replacement on the Moonlander, P followed by A on the same key. The first `UpdateLayoutTree` event for A covered 24 elements, down from 1,782. Moving the light state to the connecting line kept the change local.

The counts describe work the editor avoids. Time to reach a physical keyboard remains unmeasured. The Mac was under load. Time from a keystroke to the sampled animation frame varied and some samples got slower. On Moonlander the median went from 38 to 40.5 ms in this run. The earlier run went from 31 to 24.5 ms. The button counts agreed in both runs.
