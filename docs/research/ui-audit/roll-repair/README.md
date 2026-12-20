# All four sample layouts gained a local fix for accidental holds

Open **Board review** on the sample Corne and choose **Preview fix**. The keyboard shows F and G going down in quick succession. The preview types `fg` and explains that a one-handed shortcut needs a 280 ms hold on this config. **Save for 7 keys** saves the change. [Watch the preview, replay, save and Undo](corne-roll.mp4).

## Undo restored all four layouts

The installed [0.89.0](https://github.com/planetaryescape/keyloom/tree/1afe14311a7a6c097d427167c353aa010070caaa) showed the warning in all eight light-theme cases below. None offered a direct local save. On 20 December 2026, I repeated those cases in both themes with the Apple Silicon build from `0f60968d`. The screenshots show that build. The recording, connection failures and timing checks used `a3932f8d`, before the focus fix.

These were synthetic layouts with automatic sync off. I removed the Moonlander's chordal hold and custom hand map, removed the Glove80 profile's position limits and switched the MacBook's affected profile to `tap-hold-press`. The Corne already had a warning. These samples exercise each fix. They say nothing about how common the problem is.

| Sample | What the preview covered | What stayed put |
| --- | --- | --- |
| Corne, ZMK | Seven letters on Base | Semicolon kept the shared profile. |
| Glove80, ZMK | Seven letters on Base | This build missed [the two-key way back from Magic](../layer-return/README.md). |
| MacBook, Kanata | A, D and K on Base | The hold time stayed at 250 ms. |
| Moonlander, QMK | 13 tap-holds on Layer 1 and four on Layer 5 | The six letters in the warning kept their taps and holds. The rule for deciding between them changed. |

All 16 previews kept the save button visible and the highlighted keys clear of the panel. I scrolled to the Glove80 hint at 390 px because the more serious layer warning came first. The Moonlander list scrolls under a fixed save button. The first phone design covered the board. Reserving room for the panel kept the keys visible on the next pass.

All 16 saves and 16 undos returned HTTP 200. The library grew from 45 to 61 change sets and from 96 to 128 revisions. I compared the parsed layout document at each new head with the corresponding starting document. All four matched. The save messages accurately described a local change. No firmware was flashed and no typing was recorded.

## The review used to hide 18 of 21 keys in landscape

At 844 × 390 the [first layout](landscape-before.webp) gave the Corne just 45 px. Only three key centres were reachable. I checked each centre with `elementFromPoint`. [All 21 now reach their own keys](landscape.webp). On the [Glove80 at 320 × 568](short-glove80.webp), all 40 keys on the left half fit above the panel. Scrolling to the example moved the panel contents by 101 px and kept the page still. The [MacBook example at 480 × 320](short-demo.webp) keeps both letters on one line and leaves 44 px for Replay.

I changed F to P and closed the editor without saving. **Preview fix** used to hide the warning along with the layer strip. At 568 × 320, [Show edit](unfinished.webp) now [restores the draft](resume-edit.webp) with its Shift hold. I repeated the check at 320 × 568 and 390 × 844.

## A second window could not save a stale preview

I held one save request, saved the same preview in another window and then let the first request through. One succeeded and one received HTTP 409. One Undo brought the hint back. When a request failed before reaching the app, Save stayed disabled until **Check saved layout**. When the save landed but the reply went missing, the page picked up the new revision without another save.

I also ran `keyloom review rolls Travel --format table` with a relative data directory containing a space and an apostrophe. The printed command worked from a different directory and changed only Travel. Running it again exited with code 5. The default data directory stayed empty.

Using the keyboard alone on the Corne, I opened review, entered the preview and pressed Escape. Focus returned to **Preview fix**. I opened it again, saved and pressed Ctrl+Z. With motion enabled the first and second key animations shared their start times with the matching keys on the board. Reduced motion showed the result at once and omitted Replay.

I sent a complete `rollPreview` through `keyloom live apply` to the installed 0.89.0 server on isolated data. It refused the request without writing a revision. The new server refused an unknown hint, accepted the matching one and refused a repeat. Undo brought back the same proposed edits. A CLI save without the hint ID exited with code 2 even when there was just one hint.

## An automatic review used to close the preview

Save, undo, then reopen the preview within three seconds. In `a3932f8d`, the next automatic check sent me back to the list and lost keyboard focus. In `0f60968d`, the same preview returned on desktop and phone. Pressing Escape before the refresh left focus on **Preview fix** after it finished.

I held the two incoming review replies. While they were in flight, no preview, key marks or save controls remained. Releasing the replies brought back the matching preview and ran validation again. Closing review before releasing the replies kept it closed.

## A phone layout rule slowed down desktop review

On the Moonlander at 1440 × 900 the first candidate searched the editor for the phone panel using CSS `:has()`. Swapping the stylesheets between builds moved the slowdown with the stylesheet. Marking the compact layout directly brought the median close time down by 55 ms.

| Median time in ms | 0.89.0 | First preview `cc4e41de` | Revised `a3932f8d` |
| --- | ---: | ---: | ---: |
| Open | 111.5 | 133 | 122 |
| Close | 49.5 | 100.5 | 45.5 |

Each build ran twice in Chromium, in opposite orders, on a shared Mac. Each pass discarded two warm-ups, then timed ten opens and ten closes with reduced motion. I measured from the button click to the next animation frame after the panel appeared or disappeared. Open was still 10.5 ms slower than the installed version in this sample. Load varied during the tests.

## Reopening a review now reuses its repair

At `57ecdf8e`, opening the same review twice calculated the same fix twice. Keyloom now waits until you open the panel, then keeps just that result. A different keyboard, layout or set of findings [invalidates the result](../../../../test/web/roll-preview.test.tsx). Save still [checks the repair against the current layout](../../../../src/app/changes.ts).

We compared the React panel on the same four samples with Bun 1.3.14 and Happy DOM. Two runs alternated the old and new code and reversed the order of the boards. Each run discarded four warm-ups and measured 22 repeat opens per board. The text, controls and proposed edits matched in every pair.

| Median render time for 44 repeat opens | Before | After |
| --- | ---: | ---: |
| Corne | 5.44 ms | 3.30 ms |
| Glove80 | 10.97 ms | 7.41 ms |
| Moonlander | 9.93 ms | 3.45 ms |
| MacBook | 3.41 ms | 1.22 ms |

These times cover rendering the panel in a test document. They exclude the first open, browser layout and painting. The earlier Chromium figures above measure the whole interaction.

## Compare the same warning at two sizes

The desktop window was 1440 × 900 and the phone viewport was 390 × 844. The table shows the first working preview with reduced motion. I repeated the 16 checks at `e493d951` after the small-screen and save fixes. The recording uses the normal animation and the synthetic Corne.

| Board and width | 0.89.0 light | Revised light | Revised dark |
| --- | --- | --- | --- |
| Corne at 1440 | [Review](before-corne-l1440-review.webp) | [Review](corne-l1440-review.webp) · [Preview](corne-l1440-preview.webp) · [Saved](corne-l1440-saved.webp) | [Review](corne-d1440-review.webp) · [Preview](corne-d1440-preview.webp) · [Saved](corne-d1440-saved.webp) |
| Corne at 390 | [Review](before-corne-l390-review.webp) | [Review](corne-l390-review.webp) · [Preview](corne-l390-preview.webp) · [Saved](corne-l390-saved.webp) · [Right hand](corne-l390-other.webp) | [Review](corne-d390-review.webp) · [Preview](corne-d390-preview.webp) · [Saved](corne-d390-saved.webp) · [Right hand](corne-d390-other.webp) |
| Moonlander at 1440 | [Review](before-moonlander-l1440-review.webp) | [Review](moonlander-l1440-review.webp) · [Preview](moonlander-l1440-preview.webp) · [Saved](moonlander-l1440-saved.webp) | [Review](moonlander-d1440-review.webp) · [Preview](moonlander-d1440-preview.webp) · [Saved](moonlander-d1440-saved.webp) |
| Moonlander at 390 | [Review](before-moonlander-l390-review.webp) | [Review](moonlander-l390-review.webp) · [Preview](moonlander-l390-preview.webp) · [Saved](moonlander-l390-saved.webp) | [Review](moonlander-d390-review.webp) · [Preview](moonlander-d390-preview.webp) · [Saved](moonlander-d390-saved.webp) |
| Glove80 at 1440 | [Review](before-glove80-l1440-review.webp) | [Review](glove80-l1440-review.webp) · [Preview](glove80-l1440-preview.webp) · [Saved](glove80-l1440-saved.webp) | [Review](glove80-d1440-review.webp) · [Preview](glove80-d1440-preview.webp) · [Saved](glove80-d1440-saved.webp) |
| Glove80 at 390 | [Review](before-glove80-l390-review.webp) | [Review](glove80-l390-review.webp) · [Preview](glove80-l390-preview.webp) · [Saved](glove80-l390-saved.webp) | [Review](glove80-d390-review.webp) · [Preview](glove80-d390-preview.webp) · [Saved](glove80-d390-saved.webp) |
| MacBook at 1440 | [Review](before-macbook-l1440-review.webp) | [Review](macbook-l1440-review.webp) · [Preview](macbook-l1440-preview.webp) · [Saved](macbook-l1440-saved.webp) | [Review](macbook-d1440-review.webp) · [Preview](macbook-d1440-preview.webp) · [Saved](macbook-d1440-saved.webp) |
| MacBook at 390 | [Review](before-macbook-l390-review.webp) | [Review](macbook-l390-review.webp) · [Preview](macbook-l390-preview.webp) · [Saved](macbook-l390-saved.webp) | [Review](macbook-d390-review.webp) · [Preview](macbook-d390-preview.webp) · [Saved](macbook-d390-saved.webp) |

See [Board review](../../../blueprint/27-board-review.md#keep-quick-rolls-as-letters) for the scope of each repair and [the CLI](../../../blueprint/10-cli.md#stop-a-quick-pair-of-letters-from-turning-into-a-shortcut) to preview one from a terminal.
