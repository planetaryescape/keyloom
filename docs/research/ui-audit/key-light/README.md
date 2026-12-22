# The card follows a remap from draft to sync

On 12 December 2026 I compared the local editor with `origin/main` at `1262cd92973667155793bf6c376800fb714ac05c`. The test used the Moonlander layout in `test/fixtures/oryx/synchronized`. A manual remap changes W to B on the first layer.

## Seven checks for one remap

Each row earns one point when the observed result meets the condition. These checks target this edit. They do not measure every feature or how much someone likes the design.

| Check | Baseline | First pass | Final |
| --- | --- | --- | --- |
| A single board fills at least half the desktop wall width | 38%, fail | Pass | 72%, pass |
| The connector leaves E, R and T readable without a line across them | Fail | Pass | Pass |
| The card heading shows the original and new tap together | Fail | Pass | Pass |
| The board shows B before Apply and keeps the validator in the path | Pass | Pass | Pass |
| A manual save marks the key and offers the next step for the keyboard | Fail | Pass | Pass |
| Undo restores W and leaves no action for the old change | Pass | Fail | Pass |
| Opening W and drafting B uses at most 85 canvas text measurements on desktop | 853, fail | 121, fail | 64, pass |
| Points | 2/7 | 5/7 | 7/7 |

[Compare Home and the draft](comparison.jpg). The baseline is on the left. The local build is on the right.

[Compare the Moonlander feet](moonlander-feet.png) in light and dark themes. The first version on the left split each leg into two flat colours. The revised drawing on the right uses a tapered shaft, a separate rubber pad and shading that follows each hinge and screw. I used [ZSA's close-up](https://assets.zsa.io/images/@moonlander/legacy/3-columnar.webp) as a reference. The app draws the parts in SVG.

The first pass left a Build and flash toast after Undo. The final card shows the action only for the edited key on the saved revision. The earlier version already described the old binding in the card body. The heading now lets you check both taps without scrolling.

## Fewer measurements did not change median frame time

I used the headless Chrome setup from `scripts/refine-journey.ts` with GPU acceleration disabled. I ran `bun scripts/dev-editor.ts` on each tree with its in-memory backend. After the editor settled, I counted calls to `CanvasRenderingContext2D.measureText` from opening key index 16 through typing B. At 390 × 844 the count fell from 424 to zero. At 1440 × 900 it fell from 853 to 64. Both themes gave the same counts. The first pass removed a hint from layout and caused a second board resize. Keeping its space removed that extra resize.

For timing I opened and closed W six times per page at 1440 × 900. I ran the baseline, the candidate twice, then the baseline again. Each click started in an animation frame. I measured through the second subsequent frame and checked that the floating card existed. Both medians rounded to 67 ms over 12 opens each. This includes frame scheduling. It does not measure when the spring finishes, GPU performance or hardware sync time.

## Check the card on a phone and a desktop

Open the Moonlander. Focus W, press Enter, type B and press Enter again. Check that the card says Saved and offers Build and flash when the board needs a manual build. Press Command-Z. W must return and the saved action must disappear. With reduced motion on, the same action opens the build dialog without the moving light.

[Desktop remap](final-wide.jpg) and [phone remap](final-phone.jpg) show the light and dark runs. [Desktop boards](boards-wide.jpg) and [phone boards](boards-phone.jpg) show the source app with four scratch imports, reduced motion and both themes. The Moonlander, Glove80, Corne and MacBook each fit the page width. Phones show one half at a time.

[The simulated sync](sync.jpg) shows a failed build above a confirmed sync. A local copy of the editor fixture followed the saved revision. It reported a running build for 2.5 seconds, then failure or success. Failure left one amber key. Success cleared it. The first failure screenshot showed the card shading the error message and covering its top edge. The message now uses the space left by the hidden hint.

The sync tests cover stale and current revisions, another layout, writing and failure. When a previous version is still writing, the card names that earlier sync and leaves the new key still. No physical keyboard was flashed. The screenshots show a local candidate. A release still needs the installed desktop check.

## The Corne lighting needed a separate test

The first seven checks cannot tell whether the drawing looks like the keyboard. For this test the baseline was the first black Corne I showed on 12 December, after the earlier remap work. I set two targets before changing its lighting. Each of 11 ratios had to fall within 0.15 of the photo, and the mean absolute error had to fall from 0.3600 to 0.0360 or less.

I used the overhead view from five desk photos. The screen sample was a 1060 × 405 crop at (190, 270) in the 1440 × 900 light editor. Each point uses the median of a 5 × 5 patch. Each pixel contributes 0.2126 R + 0.7152 G + 0.0722 B in eight-bit sRGB. A ratio compares two patches in the same image. This estimates relative brightness. It does not measure calibrated luminance.

The pairs compare the gap beside E with its face, the left dial with E, the dial wall with the dial face, the plate with E, the left and right edges of R, and six pairs of caps across the board. The names identify physical positions. The drawings show the configured actions.

| Pass | Within tolerance | Mean error |
| --- | ---: | ---: |
| Previous render | 4/11 | 0.3600 |
| 1 | 6/11 | 0.1637 |
| 2 | 10/11 | 0.1080 |
| 3 | 10/11 | 0.1001 |
| 4 | 10/11 | 0.0654 |
| 5 | 10/11 | 0.0739 |
| 6 | 10/11 | 0.0556 |
| 7 | 11/11 | 0.0383 |
| 8 | 11/11 | 0.0337 |

The fifth pass made the dial wall too bright. The seventh met the tolerance but missed the average. In the eighth I softened the shadows beneath the caps. A second capture of the final board matched the eighth crop pixel for pixel.

The 10.7× reduction applies to the points used to tune the render. I moved all sample centres in both images together by every whole-pixel offset from −2 to +2 on each axis. Across those 25 offsets the median errors were 0.3700 and 0.0473, a 7.8× reduction. The worst final offset scored 0.2713. The test is sensitive to edges. It does not establish realism from other viewpoints or a preference among users. The photos, personal layouts and private comparison stay outside the repo.

## The four boards kept their edits through the preview

I opened W with Enter and typed B on the Corne, Glove80, Moonlander and MacBook. All 16 combinations of board, theme and viewport (1440 × 900 or 390 × 844) showed B on the selected key without horizontal page overflow. The first pass showed white keys in the light editor when the selected Corne and MacBook caps were black. The enlarged key now follows the cap colour and laptop deck. I opened each Corne dial in both themes and at both widths. Both secondary labels fit above their dials.

I repeated the desktop edit on an isolated copy with auto-sync off. Three layouts required an explicit choice about losing W before Apply. The Moonlander allowed the change immediately. All four showed the saved action, and Undo restored W and removed the action. After Undo all eight active layout documents matched the starting copies. These checks stop at the hardware action. They do not verify a write.

For the Corne timing check I alternated the previous and current builds in A–B–B–A order. Each run opened the left dial 13 times after the page settled. I discarded the first open of each run and timed the remaining 24 per build through the second animation frame in headless Chrome with reduced motion and GPU acceleration disabled. I set a budget of one extra 60 Hz frame (16.7 ms) on the median. The median went from 48.85 to 49.15 ms. The 95th percentile went from 60 to 62 ms. This passes the budget. It gives no evidence of a speedup.

## The Corne’s index keys keep their marks when the letters change

The desk photo shows a short raised bar near the lower edge of each index key. On 0.84.1 neither bar was visible. The target was one on each half, clear of the legends and fixed to the same physical keys when the layer changes. The Keebart definition now marks positions 18 and 23, counting from zero. Both the board and the enlarged key use that profile.

The first pass put the bar within a pixel of the text or under it in 40 of 352 synthetic label checks in Dia. The checks used the board renderer at 13 sizes from 24 to 60 px and the enlarged key at 112 px with extra actions, with dark and light caps. The second pass leaves out the bar when the board cannot confirm a single line or the enlarged key has corner actions. Lab heat also takes priority. Of the 352 labels, 260 kept a bar. Each had at least two pixels of clearance. In Advanced view, the hidden copy of the compact label suppressed both bars. Measuring the visible firmware name restored them on single lines. The first fix left 38 of 174 visible pairs less than two pixels apart. Moving the bar closer to the edge gave all 174 at least two pixels of clearance. A run without hold labels also cleared two pixels on all 272 visible pairs.

I repeated the standard view check with the 84 px editor key and empty extra actions. The gap above the bar passed on all 276 visible pairs, but the test missed the hold below it. The hold text overlapped the bar by 1.65 px. The editor now keeps the bar at least 23 px from the bottom of the key. Across the 16 editor examples, the smallest gaps were 3.14 px above and 2.15 px below. At 112 px the gaps were 4.92 px above and 4.46 px below. Filled corners still hid the bar.

I checked the board and editor at 1440 × 900 and 390 × 844 in both themes. Enter opened the focused key and Escape closed it. The candidate and 0.84.1 generated identical ZMK keymap and configuration files from the same saved layout revision. The personal captures stay outside the repository.
