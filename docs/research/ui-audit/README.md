# One save changes the layout. The keyboard confirms the write.

You know which finger hits the wrong key. You may have no idea what the firmware calls it. The [editor](../../blueprint/23-design-concept.md) should let you point to the key, predict its new behaviour, save once and see when the keyboard has it. Ask should let you do the same by describing what went wrong.

## Each edit should work in all 16 cases

Start with an isolated sample, automatic sync off and the old version open for comparison. Use the Corne, Glove80, Moonlander and MacBook. Check each in both themes at 1440 × 900 and 390 × 844. That makes 16 cases for each task. Repeat the tightest fit on a short screen, with a keyboard alone, by touch and with reduced motion. Record which build and input each check used.

Count a completed edit only if the preview predicts every changed key, one save makes that edit and one Undo restores the previous layout. Compare parsed documents. Check the other keys as well as the ones you touched. A second window must reject a stale save. A lost action needs an explicit choice.

Stop the release for an unexpected write, a false confirmation, a recording that starts without consent or a raw typing trace sent to a provider. A successful simulation still leaves the physical keyboard check open.

## 0.93.0 covers six everyday tasks

Each link gives the sample, comparison build and screens from that round. The first measurements started on [0.89.0](https://github.com/planetaryescape/keyloom/tree/1afe14311a7a6c097d427167c353aa010070caaa). Later rounds used the version named in the linked check.

| Task | Earlier result | After the change |
| --- | --- | --- |
| [Fix two letters that turn into a shortcut](roll-repair/README.md) | 0 of 8 light views offered a local fix. | All 8 did. Across both themes 16 saves and 16 undos matched. A second window refused a stale save. |
| [Read the rest of the board while editing D](key-response/README.md) | On the light MacBook, P had 2.21 to 1 contrast. The selected rim had 1.06 to 1. | Both measured 11.85 to 1. All 24 Move and Drop buttons tested were reachable. |
| [Exchange two letters and keep both holds](swap-taps/README.md) | The key card offered that choice in 0 of 16 cases. | All 16 previews kept the holds where they were. One save and one Undo worked in each case. |
| [Ask for help with typing](typing-review/README.md) | The MacBook request to watch typing led nowhere. | Ask explained the limit and offered a local review. All 16 examples ran locally. Opening and closing the review by touch started 0 recordings in 17 checks. |
| [Repeat an edit on W and E](repeat-selection/README.md) | The selection offered no Repeat. An early prompt covered 15 of 21 keys in landscape. | Undo preserved the first edit in 16 of 16 cases. All 21 keys stayed reachable through nine steps at 568 × 320. |
| [Tell which keys reached the board](key-delivery/README.md) | The saved card marked 0 of 8 keys that shared a timing change. | It marked all 8. Only the 16 matching confirmations among 256 simulated reports showed **Verified**. |

## W can share D’s hold and still type W

In 0.93.0 none of six requests opened a local hold preview. [Copying just the hold](copy-hold/README.md) worked in all 16 cases from Ask and all 16 from the key card. Each Undo restored the entire layout.

## The Glove80 sample has a way back from Magic

In 0.91.0, eight questions about leaving Magic led to chat setup. The [local guide](layer-return/README.md) answered all eight in both themes on desktop and phone. It shows which Space key to hold and which number to tap. All 12 checks on the other three samples left the question alone.

## A single edit now updates one key

In [72 replacements](key-response/README.md#editing-d-no-longer-updates-the-whole-keyboard), each edit changed the React properties of one key button. Earlier builds updated 42 on Corne, 80 on Glove80, 72 on Moonlander and 77 on MacBook. Chromium’s style calculation on Moonlander fell from 9.82 to 0.52 ms per replacement, about 19 times faster. On MacBook it fell from 0.63 to 0.34 ms, about 1.9 times faster.

Those ratios describe one part of an edit. The time between pressing a key and the next frame on Moonlander varied between runs. Opening [Board review](roll-repair/README.md#a-phone-layout-rule-slowed-down-desktop-review) still took 122 ms in one comparison, up from 111.5 ms. A [separate test of repeat opens](roll-repair/README.md#reopening-a-review-now-reuses-its-repair) measured the panel alone. We still need to time a new user completing the task.

## A physical Corne confirmed the new build on both halves

On 20 December, Keyloom 0.95.1 rebuilt a Keebart Corne Choc Pro BT layout in 292 seconds, including fetching the pinned sources and image. The new keymap matched the old one byte for byte. The new build ID let us check each half independently.

The first attempt waited 135 seconds for the right boot drive and wrote nothing. With both halves still on the earlier build, a second attempt wrote the right and then the left and verified both in 15.7 seconds. Both USB markers changed. Keyloom reported **In sync**. This measures one repeat of the same layout. It leaves unattended sync after an edit and typing performance open.

The [disconnected lab checks](typing-review/README.md#losing-usb-leaves-the-saved-review-available) used simulated replies. They needed no access to this keyboard.
