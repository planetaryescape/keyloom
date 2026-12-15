# Keyloom passed 24 of 24 checks on the sample layouts

Version 0.86.0 passed 12. The person at the keyboard knows which key gets in the way. They should be able to try a change, see what they would lose and put it back with one Undo.

On the sample Moonlander, click **Q** and press **R**. Press **Enter** to put R on that key. To keep both letters, point at **Swap Q and R**. The keys trade places in the preview. Click to save the exchange. An amber mark means the change is still waiting for the keyboard.

[Watch the desktop edit](motion/cap-desk.mp4) or [watch the touch edit](motion/cap-touch.mp4). Each 15 December recording shows a swap, Undo and a remap. The screencast ends when the simulated keyboard confirms the change. I undid the remap after recording. The earlier [desktop drag](motion/desk-edit.mp4) and [touch drag](motion/phone-edit.mp4) show the same gestures on 13 December.

![The Moonlander and a draft that can put R on Q or swap them](views/remap-d1440.webp)

## The release and the local build ran the same tasks

I compared the installed 0.86.0 binary and its source at `6b7dea0c` with the editor on `codex/keyloom-craft`. The branch starts at `0a032846`. Only documentation and instructions changed between those two starting points. The Mac used separate sample libraries with auto-sync off.

I scored the tasks on 13 December with `4aa781c54675`, then checked the timing replay again on `a5680bf10cab`. The 15 December package uses `cfcd71808fc4`. It adds layer choices, a swap preview on the card, the two position maps and the changes to Ask below. The timing tables name their builds so a later pass never inherits an earlier measurement.

Each row is worth one point. A point means the task passed in that run. A lost draft, an unchecked change, recording without a choice, a false device confirmation or a broken board would disqualify a build. The 12 points for the release count individual tasks even where its status could mislead someone. The score measures coverage. It cannot measure taste.

| Task | 0.86.0 | Local | What happened |
|---|---:|---:|---|
| Recognise the four different boards at Home and open each | 1 | 1 | All four imports opened from the wall. |
| Preserve the model, lights and recognisable case at both widths in both rooms | 1 | 1 | Moonlander, Glove80, MacBook and Corne kept their shapes in both themes at both widths. |
| See how to change, swap and copy without a tooltip | 0 | 1 | A line below the board names the gestures. The key card labels the actions. |
| Open Q, type R and commit in three actions | 1 | 1 | Q, R, Enter worked after a pause on both. Only the local build also accepted immediate Enter. |
| See all four modifiers above the 390 × 844 edit footer | 0 | 1 | All four modifiers fit in two rows above the phone footer. |
| See the original and proposed key before saving | 1 | 1 | The card pairs the original legend with the draft. |
| See the source, destination and operation during a drag | 0 | 1 | Both key faces and the operation follow the drag. |
| Release Option over a target and commit exactly what the preview says | 0 | 1 | Holding Option changes the preview immediately. Releasing it before the drop swaps. |
| Cancel a drag on the origin without opening an editor | 0 | 1 | Escape and pointer cancellation on the source leave the card closed. |
| Choose Swap, see Cancel, halves and layers at phone width | 0 | 1 | The mobile target picker keeps Cancel, the halves and the layer strip in reach. |
| Identify the clipboard binding before pasting without a tooltip | 0 | 1 | The card identifies the copied binding before Paste. |
| Undo a swap with both keys restored | 1 | 1 | A two-key swap and one Undo restored both originals. |
| Keep unfinished work across Ask and a layer change | 1 | 1 | The same unfinished change returned after Ask and a visit to another layer. |
| Reach both Review and Typing lab in Ask with no model | 0 | 1 | Review and Typing lab open without a model. |
| Route “Watch me type and suggest improvements” locally and wait for consent | 0 | 1 | The typing request opened passage and session lists. It sent no start or model request. |
| Show a useful next step for a real finding before asking the agent | 1 | 1 | Both versions offered a next step. The local marker names the issue and links to the affected keys. |
| Tell saved locally, writing and verified success apart on the changed key | 0 | 1 | Late and offline device reports can no longer mark a different revision as verified. |
| Recover from an interrupted write without claiming success | 1 | 1 | The release offered a manual flash. An eligible board now offers a direct retry and accepts one request at a time. |
| Use the board and edit with only the keyboard, including focus return | 1 | 1 | Keyboard-only navigation returned focus to the edited slot. Undo restored Q. |
| No page overflow or axe violations in 40 reference states | 1 | 1 | All 40 reference views passed the axe and page width checks in each build. |
| No essential movement in reduced motion | 1 | 1 | Reduced motion skips the lift and travel. Save and Undo still work. |
| At most three updates to an untouched key in a 110-move drag | 0 | 1 | The untouched key stayed below the three-update limit while dragging. |
| At most three updates to an untouched key in a 110-move hover | 0 | 1 | The untouched key stayed below the same limit during hover. |
| No extra frame gaps per 110 drag events at matched load | 1 | 1 | The release sets the reference count. Compare runs in the timing table. |
| Total | 12 | 24 | |

## Ask found a local next step for 110 of 124 named edits

I typed [the same 55 requests](requests.json) on each of the four sample layouts. Each request started with the base layer open and no key selected. I counted what the editor offered before submission. Opening each layout was the only write request. No message went to a provider.

| What appeared for a named edit | 0.86.0 | 15 December |
|---|---:|---:|
| A remap draft to open | 0 | 33 |
| A swap to preview | 0 | 27 |
| A copy to preview | 0 | 20 |
| A choice of physical key | 0 | 17 |
| A choice of left or right modifier | 0 | 4 |
| A choice of layer | 0 | 9 |
| The missing key and a way to select positions instead | 0 | 14 |
| No local suggestion | 124 | 0 |

Questions, instructions with several steps and changes that did nothing accounted for 52 other trials. Neither build offered an edit. Of 20 requests to watch typing, the release selected Typing lab three times. The new build offered the lab 15 times and explained the MacBook limit five times. The remaining 24 trials covered menu commands and related wording. Asking to type without saving a recording never started the lab.

On Corne, try “Swap Left and Right”. Choose [Show Nav](views/layer-offer-Corne-d390.webp) to see [both keys](views/layer-there-Corne-d390.webp) with the message still in place. A fresh Enter opens [the preview](views/layer-preview-Corne-d390.webp). On Moonlander, “Change Escape to Control” asks [which Escape](views/sided-choice-Moonlander-l1440.webp), then [which Control](views/sided-right-Moonlander-l1440.webp). The [draft](views/sided-draft-Moonlander-l1440.webp) keeps the side in the name.

I saved eight arrow swaps, four on Corne and four on Moonlander. Each change touched only the two positions on the chosen layer. Every Undo restored the whole layout byte for byte. I checked six remaps to Right Control and three swaps with Right Option the same way.

On Corne, try [“copy ; to /”](views/copy-ask-d390.webp). The semicolon key sends Command when held. Copying it would [remove the last Slash](views/copy-risk-d390.webp). Choose [Preview a swap to keep both](views/copy-swap-d390.webp) to move the hold with the semicolon and put Slash in its place. You can still cancel.

![Swap Left and Right on the Corne Nav layer](views/layer-there-Corne-d1440.webp)

## The 15 December editor kept unrelated keys still

The [packaged build measurements](interaction-results.json) cover another 12 drags and 12 hover passes in each binary. On the semicolon key the frame probe saw no changes during those passes. As a cross-check I selected that key and changed its draft to Y. The probe saw the change in both builds.

| Measurement | 0.86.0 | 15 December |
|---|---:|---:|
| Updates to an untouched key over 12 drags | 1,320 | 0 |
| Updates to that key over 12 hover passes | 336 | 0 |
| Layout calculations in six separate hover passes | 267 | 0 |
| Drag frame gaps over 33.4 ms | 13 | 5 |
| Hover frame gaps over 33.4 ms | 5 | 2 |
| Median frame time on hover and drag | 8.3 ms | 8.3 ms |
| 95th percentile hover frame time | 16.55 ms | 9.2 ms |
| 95th percentile drag frame time | 17.2 ms | 9.2 ms |
| Frame gaps over nine layer switches | 47 | 11 |
| Editor script before compression | 2,136,090 B | 1,827,426 B |

I also tested the cost of typing in Ask. I typed eight requests twice on each layout, with 17 ms between keys. In the first pass at `c7913ccb`, the field had already changed again by the next animation frame for 62 of 1,504 inputs. That count fell to zero. The 95th percentile wait for the next animation frame fell from 47.5 to 7.7 ms on Glove80. This measures the browser callback. A display can take longer to show the pixels.

In a separate test I typed 126 characters into Ask on Glove80. At 390 pixels wide the browser spent 190.4 ms recalculating styles in the first pass and 14.7 ms in the packaged build. Layout calculations fell from 396 to 144 at each of three widths. Those gains apply to specific work in this editor. They do not establish a tenfold speedup for the whole app.

## The 13 December editor updated an untouched key four times over 12 drags

[Measurements from the two binaries](measures.json) include each run. In 12 drags across the top row, the untouched semicolon key updated 4 times in the local build. It updated 1,324 times in the release. That 331-fold difference measures changes to one key’s props. The timings below measure how smoothly the browser drew the board.

| Measurement | 0.86.0 | Local |
|---|---:|---:|
| Updates to an untouched key over 12 drags | 1,324 | 4 |
| Updates to that key over 12 hover passes | 336 | 0 |
| Layout calculations in six separate hover passes | 268 | 0 |
| Drag frame gaps over 33.4 ms | 14 | 3 |
| Hover frame gaps over 33.4 ms | 10 | 7 |
| Median frame time on hover and drag | 8.3 ms | 8.3 ms |
| 95th percentile hover frame time | 16.7 ms | 9.3 ms |
| 95th percentile drag frame time | 16.65 ms | 9.2 ms |
| Frame gaps over nine layer switches | 65 | 13 |
| Paint events for a violet to red layer change | 731 | 45 |
| Total paint time for that layer change | 11.33 ms | 11.18 ms |
| Layout calculations during an edit | 130 | 14 |
| Total paint time during the edit | 46.95 ms | 15.1 ms |
| Editor script before compression | 2,136,090 B | 1,799,096 B |

The Mac build with the corrected replay served 1,799,403 bytes of JavaScript, 307 more than the version in this timing table. The 15 December package served 1,827,426 bytes, 14.45% below the release. Each used the production React runtime.

On `a5680bf10cab` I repeated the 40 standard views, 60 swap views and 16 typing requests. I also repeated three 110-event passes each for hover and drag. The untouched key updated once across all three drags and never on hover. All four layouts matched their starting copies after Undo.

In an earlier pair, the release had 5 long hover gaps and the local build had 11. The browser laid out the page every time the highlight moved onto or off a key. Hiding the existing highlight removed that work. Across six separate passes the release did 268 layout calculations and the final build did none. Each of the six idle, hover and keyboard focus views had a pixel-identical match in repeated captures of the board before and after that change.

The 13 December comparison had 10 long hover gaps in the release and 7 in the local build. This machine also ran other work. Small differences in frame counts can vary between runs. The median stayed at 8.3 ms. For the layer change, the browser painted far fewer times but spent almost the same total time painting.

### How to repeat the measurements

1. Start each binary in its own scratch directory. Import the same Moonlander, Glove80, Corne and MacBook ANSI samples. Keep auto-sync off. Use Chromium at 1440 × 900. Use 390 × 844 for the phone checks. Try both themes.
2. On the light Moonlander, move from Q to P and back in 55 pointer events each way. Hover first and then hold the pointer down for a drag. Wait 40 ms after each pass. Escape cancels the drag. Move off the board before lifting. Reject a run if it opened a card, changed the key count or missed a pointer event.
3. On each animation frame, compare the React props object on the semicolon key at zero-based index 40 with its previous value. Count changes of identity. This gives a lower bound because work between frames can escape the probe. Alternate binaries in four sets of three runs. Add up the counts and gaps. For the median and the 95th percentile, take the median of the 12 per-run values. In six more hover passes, use the Chromium performance counters to record how many times the page recalculates layout.
4. On the dark board, repeat layers 2, 3, 1 three times. Count frame intervals above 33.4 ms during the first 800 ms of each switch. Separately, take a browser trace from violet to red. On the light board, trace typing R in the editor, opening the tap picker and closing it with Escape. The paint and layout rows count browser trace events in one pass. Their times add up event durations.
5. On W, change the draft to B. Both binaries made 64 canvas text measurements on desktop and zero on the phone in both themes. The limit is 85. Compare bytes before transfer compression for the script the server returns.

## Three early versions cost too much

A first lighting pass increased the long gaps over nine layer switches from 40 to 51. Fading the light on a separate surface brought that run down to 18. Lifting every key on hover produced 54 long gaps over 12 passes. The lift now starts on press. Promoting each face during a drag produced 155 compositor layers. Moving the button as one piece used 81 during the drag and five at rest. These exploratory runs used earlier builds and different machine loads. The table uses only the matched runs.

## A swap keeps both letters

On the Glove80, [put R on Q](views/draft-Glove80-l1440.webp) and [point at Swap](views/hover-Glove80-l1440.webp). The two position maps show where your fingers will land. The keycaps follow separate paths. I paused each at 41 points in eight Q and R previews and five previews with other keys. The closest pair had 4.1 pixels between the key rectangles. The button stayed put. With reduced motion, neither cap moved.

Keyboard focus shows the same preview. I tried five touch sequences on four boards. A hold showed the exchange. Lifting a finger, dragging away and cancelling all left the mapping alone. A separate tap saved it. Undo [restored the starting keys](views/restored-Glove80-l390.webp).

The sample Glove80, MacBook and Corne layouts each had one Q. Replacing it outright would lose that letter. The card now says **You’d lose Q** and focuses the explanation if you follow the link. Pressing Enter there left both choices alone. The full home-row warning also fit at 320, 360, 375, 390 and 540 pixels.

The four boards each passed four runs at two widths and in both themes. In every run, **Swap Q and R** made one change and one Undo restored both keys. On the MacBook, the Q + W combo stayed on its physical keys. The 60 views across these runs passed the axe and page-width checks alongside the 40 reference views. The [13 December checks](measures.json) and [15 December checks](interaction-results.json) record whether both keys started, changed and returned as expected.

I checked the saved files too. For each board, the four runs produced identical layout documents for each step. I ran `keyloom generate` on one sequence per board, before the swap, after it and after Undo. That wrote 30 files. Only the Q and R bindings changed in the Moonlander’s `keymap.c`, the Glove80 and Corne `.keymap` files and the MacBook’s `keyloom.kbd`. I checked the MacBook file’s body checksum and ignored the revision stamps when comparing the files. Undo restored all four sets of mappings.

For Moonlander, Glove80 and Corne I also ran `keyloom emulate` against the saved revisions. QMK and ZMK both ran in Docker. I tapped four physical positions in the same order each time. Every step produced four key presses and four releases. Undo restored the original reports, including their times. These runs model firmware logic. They cannot check a physical switch, a cable or a split keyboard’s connection.

| Positions on the original layer | Before | After Swap | After Undo |
|---|---|---|---|
| Moonlander 16, 19, 17, 18 | qrwe | rqwe | qrwe |
| Glove80 24, 27, 25, 26 | qrwe | rqwe | qrwe |
| Corne 2, 5, 3, 4 | qrwe | rqwe | qrwe |

Kanata’s [v1.12.0 simulator](https://github.com/jtroo/kanata/tree/02242ef761ef43b860eac30067ce86904be7d466/simulated_input) ran the three generated MacBook files. The same script supplied five inputs to each file. All 15 output key presses and all 15 releases matched the expected sequence. The Q + W combo kept producing Escape, even while a tap on the Q position produced R.

| Physical input | Before | After Swap | After Undo |
|---|---|---|---|
| Q | Q | R | Q |
| R | R | Q | R |
| Q + W together | Escape | Escape | Escape |
| W | W | W | W |
| E | E | E | E |

I repeated the generation on 15 December with the packaged editor’s saved changes. All 30 files matched the earlier run after I checked the layout and revision stamps against each sample database and verified the Kanata checksums. Kanata produced the same 30 events again. The [measurements](measures.json) include the exact input script. The simulator read only the sample files. I made no change to the Mac’s active keyboard layout.

## Three accidental holds disappeared in a replay

I used a scripted Moonlander session with 212 key events. S acts as Option when held. In one example, D went down 150 ms into a 260 ms press on S. The old chart put the start of D at 110 ms. The [new chart](views/timing-d1440.webp) marks the press at 150 ms. The readout gives no release time for D, so the chart leaves it out.

Keyloom tried a longer tap limit on the home row. In the test model, moving from 200 to 280 ms removed three accidental holds, introduced none and left two unrelated typos. Undo brought the three holds back. This result applies to the sample. A different typist may need a different limit.

In the browser, opening the replay left the layout alone. Apply saved one change. Undo restored the original layout byte for byte. At 320 pixels wide, I could open the details with the keyboard, read the last line and return to the same suggestion. Reduced motion kept the chart still. These replay views were extra checks outside the original 24 tasks.

On the same recording in 0.86.0, axe found missing table rows in all four replay views. It also found a scroll area that the keyboard could not reach on both phone views. The local replay uses a table with headers and a scroll area the keyboard can reach. All six local views passed the axe checks. The [measurements](measures.json) include each marker’s position.

### The first key in a QMK replay now behaves like the next two

In the older command-line replay the first pair triggered Shift. The next two triggered Option and D. QMK treats a combo timer at zero as unset. Typing lab already let the clock run for 100 ms before the first input. The command-line emulator now does the same and subtracts that time from the reports. The first press still appears at 0 ms.

I replayed the three pairs with the saved setting, after Apply and after Undo. They produced Option and D three times, then `sdsdsd`, then Option and D three times. The separate Q, R, W and E test kept the same outputs and times.

## Two keyboards needed different fixes for the same keystrokes

I repeated a separate [typing test](../../../../test/lab/emulator.docker.test.ts) through the QMK and ZMK firmware engines in Docker. Each sample started with four accidental holds. I applied each suggestion to a copy of that layout and replayed the same four S and D pairs. S was down for 260 ms. D went down at 150 ms and came up at 190 ms.

| Sample | Change Keyloom found | Holds before | Holds after | New misfires |
|---|---|---:|---:|---:|
| Moonlander with QMK | Raise the home row tap limit from 200 to 280 ms | 4 | 0 | 0 |
| Glove80 with ZMK | Treat S as a modifier only when the next key is on the other hand | 4 | 0 | 0 |

Each search had a budget of four trials after the first replay. Other settings went untested. In separate checks, each firmware engine produced 30 reports from 30 input events. Sending the events through the simulated recording connection and replaying them reproduced every report.

I also tried the native helper with simulated HID and serial devices. Each completed two sessions. I stopped the helper during a third. Both times, keyloom marked the recording incomplete and refused to analyse it.

## A save can finish before the keyboard does

The browser delayed validation while the person closed the card, changed the draft, discarded the edit or pressed Enter twice. A warning and a rejection also went through this path. Only the unchanged draft with a passing check sent a write. Repeated Enter sent one. The tests cover late replies, a different revision, Undo, a lost connection and retry after failure. The local server saved real layout revisions in a scratch library. Intercepted reports supplied the hardware states.

In each of four views, only one of 12 simulated reports marked the key as verified. The report had to match the saved revision. A stale reply left the key pending. Disconnecting after confirmation removed the checkmark and kept the edit. Two quick clicks on Retry sent one request. Holding Enter as the sync menu opened sent none. A fresh Enter sent one.

![A saved change is still waiting for the Moonlander](views/applied-l1440.webp)

Ask handled a swap, a copy, a review and a request to watch typing without a model. On all four boards, “Can you watch me type and suggest improvements?” opened a local choice or explanation. The MacBook explained why it could not record. The phone offered earlier sessions. None of these requests started a recording. The desktop lab waits for **Start listening**. In five views I opened [older sessions](views/all-sessions-d390.webp), cancelled a deletion and confirmed a separate one. The browser sent one deletion in each run. The session list came from a test fixture.

With a scripted model, the repair flow waited for Send and then Apply. Undo removed the repair. In Typing lab a scripted passage exercised mistakes, Backspace and a hold. A suggestion that could not pass validation stayed unavailable. No personal layouts, live typing, paid model or physical flash took part. The remaining check is to confirm the same experience on a connected keyboard with permission to write it.

## The button stays where the finger left it

The person I designed for knows which key gets in the way. They want to try another layout without losing the one that works. I took two ideas from [Apple’s design talk](https://developer.apple.com/videos/play/wwdc2026/250/). Give people a choice of how to make the change and let them get back in one step. Clicking the cap, dragging it or asking for a swap all lead to the same Undo.

In the [edit view](views/remap-d1440.webp), the line to the selected key stays visible while the rest of the board recedes. A copy of the cap lifts into the editor. The original button keeps its place and gets focus back when the card closes. On [a phone](views/swap1-l390.webp), the card gives up its space while the person chooses a second key. This leaves room for Cancel, the other half and the layers.

I measured the distance from the centre of the line’s dot to the nearest edge of the rounded key face. The calculation includes rotation and scale. The first test opened 11 keys and resized the window repeatedly, including a trip to phone width and back. I measured eight desktop stops per key, including the return to the starting size. The second test used 14 keys at four desktop sizes. It included angled thumb keys, a Corne Choc Pro BT and the Ploopy A+.

| Where the connector landed | 0.86.0 | 15 December |
|---|---:|---:|
| More than 2 pixels from the key edge after resize | 70 of 88 | 0 of 88 |
| Largest miss after resize | 122.93 px | 0.36 px |
| Selected key cut off by the viewport | 15 of 88 | 0 of 88 |
| Selected key covered by the card | 3 of 88 | 0 of 88 |
| More than 2 pixels away in the second test | 39 of 56 | 0 of 56 |
| Largest miss in the second test | 92.52 px | 0.35 px |

I then checked 84 swaps. The first design drew crossing lines in 25 of the 76 views with both keys on screen. The final version drew none that crossed. When one key was out of view, the card showed [both positions on maps](views/hover-Moonlander-d390.webp) and drew one line to the visible key.

On the Glove80 at 568 × 320, the header took 131 pixels and hid the modifier buttons. Removing the repeated hold name brought it down to 63 pixels. All four buttons fit in 24 of 24 draft views, up from 20. Following the loss warning scrolls the card on a phone. The upper two buttons scroll out of view to make room for the choices.

One spacing problem remains after saving on a disconnected board. At 320 × 568 the footer covers part of the lower modifiers until you scroll or expand the sheet. At 390 × 844 it crowds the last line of help. The 24 checks score the initial draft separately from the saved state.

In a first pass, the text for a held key ran past 20 of 60 preview key faces. It now fits all 60. All 230 hold labels on the boards fit in both passes. I also checked 3,640 keys across 78 views of the sample layers. No label extended more than one pixel past its available space.

Compare the [Glove80](views/well-l1440.webp) with the [Corne](views/choc-l1440.webp) and [MacBook](views/deck-d1440.webp). The Glove80’s front edges follow the slope of each column. The sample Corne has a short, thin case and a separate thumb row. The MacBook has a flat deck. A preview uses the key’s lighting and the physical profile of its position.

A colour change can be hard to spot on a glowing key. The [check in progress](views/sim-verifying-d390.webp), [confirmation](views/sim-confirmed-d390.webp) and [failure](views/sim-failed-d390.webp) each have their own words. The contrast tests passed for the theme colours, non-text states and legends under LED light. They check the front print against a 4.5 to 1 minimum in both themes.

## The captures cover light, dark, touch and keyboard use

The 40 shared views each passed the page-width and axe checks. With only the keyboard, the user could open the Moonlander, reach Q, save R, close the card and return focus to the changed key. Undo restored Q. The picker followed the arrow keys even at 1280 × 577. On a phone, the user could reach all six layers. The editor keeps a key visible above the footer and puts the four modifiers together. Reduced motion skips the key flight.

The first ten rows are the shared views. The 15 December package supplied those views, the key card swaps, local commands, typing history and connection states. The earlier captures show the other flows, including the typing replay. Desktop sessions use synthetic input. Phone captures use a touch viewport. Simulated reports supplied the building, writing, verified, failed and offline views. A scripted provider supplied the repair proposal.

| View | Desktop light | Desktop dark | Phone light | Phone dark |
|---|---|---|---|---|
| Home | [Light](views/wall-l1440.webp) | [Dark](views/wall-d1440.webp) | [Light](views/wall-l390.webp) | [Dark](views/wall-d390.webp) |
| Moonlander | [Light](views/desk-l1440.webp) | [Dark](views/desk-d1440.webp) | [Light](views/desk-l390.webp) | [Dark](views/desk-d390.webp) |
| Glove80 | [Light](views/well-l1440.webp) | [Dark](views/well-d1440.webp) | [Light](views/well-l390.webp) | [Dark](views/well-d390.webp) |
| MacBook | [Light](views/deck-l1440.webp) | [Dark](views/deck-d1440.webp) | [Light](views/deck-l390.webp) | [Dark](views/deck-d390.webp) |
| Corne | [Light](views/choc-l1440.webp) | [Dark](views/choc-d1440.webp) | [Light](views/choc-l390.webp) | [Dark](views/choc-d390.webp) |
| Key editor | [Light](views/card-l1440.webp) | [Dark](views/card-d1440.webp) | [Light](views/card-l390.webp) | [Dark](views/card-d390.webp) |
| R on Q or swap them | [Light](views/remap-l1440.webp) | [Dark](views/remap-d1440.webp) | [Light](views/remap-l390.webp) | [Dark](views/remap-d390.webp) |
| Disconnected keyboard | [Light](views/sync-l1440.webp) | [Dark](views/sync-d1440.webp) | [Light](views/sync-l390.webp) | [Dark](views/sync-d390.webp) |
| Review | [Light](views/review-l1440.webp) | [Dark](views/review-d1440.webp) | [Light](views/review-l390.webp) | [Dark](views/review-d390.webp) |
| Ask without a model | [Light](views/ask-l1440.webp) | [Dark](views/ask-d1440.webp) | [Light](views/ask-l390.webp) | [Dark](views/ask-d390.webp) |
| Choose the second key | [Light](views/swap1-l1440.webp) | [Dark](views/swap1-d1440.webp) | [Light](views/swap1-l390.webp) | [Dark](views/swap1-d390.webp) |
| Paste preview | [Light](views/paste1-l1440.webp) | [Dark](views/paste1-d1440.webp) | [Light](views/paste1-l390.webp) | [Dark](views/paste1-d390.webp) |
| Saved locally | [Light](views/applied-l1440.webp) | [Dark](views/applied-d1440.webp) | [Light](views/applied-l390.webp) | [Dark](views/applied-d390.webp) |
| Unfinished edit | [Light](views/pending-l1440.webp) | [Dark](views/pending-d1440.webp) | [Light](views/pending-l390.webp) | [Dark](views/pending-d390.webp) |
| Confirm a swap in Ask | [Light](views/ask-confirm-l1440.webp) | [Dark](views/ask-confirm-d1440.webp) | [Light](views/ask-confirm-l390.webp) | [Dark](views/ask-confirm-d390.webp) |
| MacBook recording limit | [Light](views/watch-MacBook-l1440.webp) | [Dark](views/watch-MacBook-d1440.webp) | [Light](views/watch-MacBook-l390.webp) | [Dark](views/watch-MacBook-d390.webp) |
| Check the connection from Ask | [Light](views/status-open-l1440.webp) | [Dark](views/status-open-d1440.webp) | [Light](views/status-open-l390.webp) | [Dark](views/status-open-d390.webp) |
| Open the layout review from Ask | [Light](views/review-open-l1440.webp) | [Dark](views/review-open-d1440.webp) | [Light](views/review-open-l390.webp) | [Dark](views/review-open-d390.webp) |
| Ask to practise on a Moonlander | [Light](views/watch-Moonlander-l1440.webp) | [Dark](views/watch-Moonlander-d1440.webp) | [Light](views/watch-Moonlander-l390.webp) | [Dark](views/watch-Moonlander-d390.webp) |
| Find an unfinished change | [Light](views/reason-ask-l1440.webp) | [Dark](views/reason-ask-d1440.webp) | [Light](views/reason-ask-l390.webp) | [Dark](views/reason-ask-d390.webp) |
| Return to the change and its reason | [Light](views/reason-resume-l1440.webp) | [Dark](views/reason-resume-d1440.webp) | [Light](views/reason-resume-l390.webp) | [Dark](views/reason-resume-d390.webp) |
| Choose a local typing command | [Light](views/ask-typing-l1440.webp) | [Dark](views/ask-typing-d1440.webp) | [Light](views/ask-typing-l390.webp) | [Dark](views/ask-typing-d390.webp) |
| Choose a typing passage | [Light](views/ask-lab-l1440.webp) | [Dark](views/ask-lab-d1440.webp) | [Light](views/ask-lab-l390.webp) | [Dark](views/ask-lab-d390.webp) |
| Recent practice sessions | [Light](views/recordings-l1440.webp) | [Dark](views/recordings-d1440.webp) | [Light](views/recordings-l390.webp) | [Dark](views/recordings-d390.webp) |
| Earlier sessions | [Light](views/all-sessions-l1440.webp) | [Dark](views/all-sessions-d1440.webp) | [Light](views/all-sessions-l390.webp) | [Dark](views/all-sessions-d390.webp) |
| Check before deleting a session | [Light](views/remove-session-l1440.webp) | [Dark](views/remove-session-d1440.webp) | [Light](views/remove-session-l390.webp) | [Dark](views/remove-session-d390.webp) |
| Building | [Light](views/sim-building-l1440.webp) | [Dark](views/sim-building-d1440.webp) | [Light](views/sim-building-l390.webp) | [Dark](views/sim-building-d390.webp) |
| Writing to the keyboard | [Light](views/sim-writing-l1440.webp) | [Dark](views/sim-writing-d1440.webp) | [Light](views/sim-writing-l390.webp) | [Dark](views/sim-writing-d390.webp) |
| Checking the revision | [Light](views/sim-verifying-l1440.webp) | [Dark](views/sim-verifying-d1440.webp) | [Light](views/sim-verifying-l390.webp) | [Dark](views/sim-verifying-d390.webp) |
| Verified by the device | [Light](views/sim-confirmed-l1440.webp) | [Dark](views/sim-confirmed-d1440.webp) | [Light](views/sim-confirmed-l390.webp) | [Dark](views/sim-confirmed-d390.webp) |
| Retry a failed sync | [Light](views/sim-failed-l1440.webp) | [Dark](views/sim-failed-d1440.webp) | [Light](views/sim-failed-l390.webp) | [Dark](views/sim-failed-d390.webp) |
| Auto-sync paused | [Light](views/sim-paused-l1440.webp) | [Dark](views/sim-paused-d1440.webp) | [Light](views/sim-paused-l390.webp) | [Dark](views/sim-paused-d390.webp) |
| Connection lost | [Light](views/sim-offline-l1440.webp) | [Dark](views/sim-offline-d1440.webp) | [Light](views/sim-offline-l390.webp) | [Dark](views/sim-offline-d390.webp) |
| Trackball | [Light](views/trackball-l1440.webp) | [Dark](views/trackball-d1440.webp) | [Light](views/trackball-l390.webp) | [Dark](views/trackball-d390.webp) |
| Mouse | [Light](views/mouse-l1440.webp) | [Dark](views/mouse-d1440.webp) | [Light](views/mouse-l390.webp) | [Dark](views/mouse-d390.webp) |
| Encoders | [Light](views/encoders-l1440.webp) | [Dark](views/encoders-d1440.webp) | [Light](views/encoders-l390.webp) | [Dark](views/encoders-d390.webp) |
| Switch keyboard | [Light](views/switch-l1440.webp) | [Dark](views/switch-d1440.webp) | [Light](views/switch-l390.webp) | [Dark](views/switch-d390.webp) |
| Two keys do nothing | [Light](views/onboard-l1440.webp) | [Dark](views/onboard-d1440.webp) | [Light](views/onboard-l390.webp) | [Dark](views/onboard-d390.webp) |
| Affected keys | [Light](views/open-l1440.webp) | [Dark](views/open-d1440.webp) | [Light](views/open-l390.webp) | [Dark](views/open-d390.webp) |
| Edit a flagged key | [Light](views/from-hint-l1440.webp) | [Dark](views/from-hint-d1440.webp) | [Light](views/from-hint-l390.webp) | [Dark](views/from-hint-d390.webp) |
| One key does nothing | [Light](views/problem-l1440.webp) | [Dark](views/problem-d1440.webp) | [Light](views/problem-l390.webp) | [Dark](views/problem-d390.webp) |
| Review a repair request | [Light](views/plan-l1440.webp) | [Dark](views/plan-d1440.webp) | [Light](views/plan-l390.webp) | [Dark](views/plan-d390.webp) |
| Proposed change | [Light](views/proposed-l1440.webp) | [Dark](views/proposed-d1440.webp) | [Light](views/proposed-l390.webp) | [Dark](views/proposed-d390.webp) |
| Repair saved | [Light](views/saved-repair-l1440.webp) | [Dark](views/saved-repair-d1440.webp) | [Light](views/saved-repair-l390.webp) | [Dark](views/saved-repair-d390.webp) |
| Typing a passage | [Light](views/play-text-l1440.webp) | [Dark](views/play-text-d1440.webp) | — | — |
| A hold and tap | [Light](views/play-pair-l1440.webp) | [Dark](views/play-pair-d1440.webp) | — | — |
| A suggestion that needs more work | [Light](views/readout-l1440.webp) | [Dark](views/readout-d1440.webp) | — | — |
| A timing change that fixed three holds | [Light](views/timing-l1440.webp) | [Dark](views/timing-d1440.webp) | [Light](views/timing-l390.webp) | [Dark](views/timing-d390.webp) |
| Drag with Option | [Light](views/drag-copy-l1440.webp) | — | — | — |
| Release Option | [Light](views/drag-swap-l1440.webp) | — | — | — |
| Paste result | [Light](views/pasted-l1440.webp) | — | — | — |
| Touch and hold | — | — | [Light](views/held-l390.webp) | [Dark](views/held-d390.webp) |
| Choose the target by touch | — | — | [Light](views/touch-swap-l390.webp) | [Dark](views/touch-swap-d390.webp) |
| Corne warning before a swap | [Light](views/draft-Corne-l1440.webp) | [Dark](views/draft-Corne-d1440.webp) | [Light](views/draft-Corne-l390.webp) | [Dark](views/draft-Corne-d390.webp) |
| Corne, choose what to keep | [Light](views/lost-Corne-l1440.webp) | [Dark](views/lost-Corne-d1440.webp) | [Light](views/lost-Corne-l390.webp) | [Dark](views/lost-Corne-d390.webp) |
| MacBook, choose what to keep | [Light](views/lost-MacBook-l1440.webp) | [Dark](views/lost-MacBook-d1440.webp) | [Light](views/lost-MacBook-l390.webp) | [Dark](views/lost-MacBook-d390.webp) |
| Glove80, choose what to keep | [Light](views/lost-Glove80-l1440.webp) | [Dark](views/lost-Glove80-d1440.webp) | [Light](views/lost-Glove80-l390.webp) | [Dark](views/lost-Glove80-d390.webp) |
| Both letters saved on the Glove80 layout | [Light](views/saved-Glove80-l1440.webp) | [Dark](views/saved-Glove80-d1440.webp) | [Light](views/saved-Glove80-l390.webp) | [Dark](views/saved-Glove80-d390.webp) |
| MacBook needs kanata | [Light](views/saved-MacBook-l1440.webp) | [Dark](views/saved-MacBook-d1440.webp) | [Light](views/saved-MacBook-l390.webp) | [Dark](views/saved-MacBook-d390.webp) |
| Corne needs initial setup | [Light](views/saved-Corne-l1440.webp) | [Dark](views/saved-Corne-d1440.webp) | [Light](views/saved-Corne-l390.webp) | [Dark](views/saved-Corne-d390.webp) |
| Both letters saved on the Moonlander layout | [Light](views/saved-Moonlander-l1440.webp) | [Dark](views/saved-Moonlander-d1440.webp) | [Light](views/saved-Moonlander-l390.webp) | [Dark](views/saved-Moonlander-d390.webp) |
| Edit Q on a Glove80 | [Light](views/draft-Glove80-l1440.webp) | [Dark](views/draft-Glove80-d1440.webp) | [Light](views/draft-Glove80-l390.webp) | [Dark](views/draft-Glove80-d390.webp) |
| Preview the exchange on a Glove80 | [Light](views/hover-Glove80-l1440.webp) | [Dark](views/hover-Glove80-d1440.webp) | [Light](views/hover-Glove80-l390.webp) | [Dark](views/hover-Glove80-d390.webp) |
| Undo the exchange | [Light](views/restored-Glove80-l1440.webp) | [Dark](views/restored-Glove80-d1440.webp) | [Light](views/restored-Glove80-l390.webp) | [Dark](views/restored-Glove80-d390.webp) |
| Preview the exchange on a Moonlander | [Light](views/hover-Moonlander-l1440.webp) | [Dark](views/hover-Moonlander-d1440.webp) | [Light](views/hover-Moonlander-l390.webp) | [Dark](views/hover-Moonlander-d390.webp) |
| Copy the semicolon key to Slash | [Light](views/copy-ask-l1440.webp) | [Dark](views/copy-ask-d1440.webp) | [Light](views/copy-ask-l390.webp) | [Dark](views/copy-ask-d390.webp) |
| Check what would happen to Slash | [Light](views/copy-risk-l1440.webp) | [Dark](views/copy-risk-d1440.webp) | [Light](views/copy-risk-l390.webp) | [Dark](views/copy-risk-d390.webp) |
| Keep both actions | [Light](views/copy-swap-l1440.webp) | [Dark](views/copy-swap-d1440.webp) | [Light](views/copy-swap-l390.webp) | [Dark](views/copy-swap-d390.webp) |
| Choose an Escape key | [Light](views/sided-choice-Moonlander-l1440.webp) | [Dark](views/sided-choice-Moonlander-d1440.webp) | [Light](views/sided-choice-Moonlander-l390.webp) | [Dark](views/sided-choice-Moonlander-d390.webp) |
| Choose a Control key | [Light](views/sided-right-Moonlander-l1440.webp) | [Dark](views/sided-right-Moonlander-d1440.webp) | [Light](views/sided-right-Moonlander-l390.webp) | [Dark](views/sided-right-Moonlander-d390.webp) |
| Right Control before saving | [Light](views/sided-draft-Moonlander-l1440.webp) | [Dark](views/sided-draft-Moonlander-d1440.webp) | [Light](views/sided-draft-Moonlander-l390.webp) | [Dark](views/sided-draft-Moonlander-d390.webp) |
| Find the arrows on the Corne | [Light](views/layer-offer-Corne-l1440.webp) | [Dark](views/layer-offer-Corne-d1440.webp) | [Light](views/layer-offer-Corne-l390.webp) | [Dark](views/layer-offer-Corne-d390.webp) |
| Keep the request on Nav | [Light](views/layer-there-Corne-l1440.webp) | [Dark](views/layer-there-Corne-d1440.webp) | [Light](views/layer-there-Corne-l390.webp) | [Dark](views/layer-there-Corne-d390.webp) |
| Review both arrows on Nav | [Light](views/layer-preview-Corne-l1440.webp) | [Dark](views/layer-preview-Corne-d1440.webp) | [Light](views/layer-preview-Corne-l390.webp) | [Dark](views/layer-preview-Corne-d390.webp) |
| Swap the arrows on Nav | [Light](views/layer-saved-Corne-l1440.webp) | [Dark](views/layer-saved-Corne-d1440.webp) | [Light](views/layer-saved-Corne-l390.webp) | [Dark](views/layer-saved-Corne-d390.webp) |
| Choose a layer on the Moonlander | [Light](views/layer-offer-Moonlander-l1440.webp) | [Dark](views/layer-offer-Moonlander-d1440.webp) | [Light](views/layer-offer-Moonlander-l390.webp) | [Dark](views/layer-offer-Moonlander-d390.webp) |
| See the keys on that layer | [Light](views/layer-there-Moonlander-l1440.webp) | [Dark](views/layer-there-Moonlander-d1440.webp) | [Light](views/layer-there-Moonlander-l390.webp) | [Dark](views/layer-there-Moonlander-d390.webp) |
| Check the change on that layer | [Light](views/layer-preview-Moonlander-l1440.webp) | [Dark](views/layer-preview-Moonlander-d1440.webp) | [Light](views/layer-preview-Moonlander-l390.webp) | [Dark](views/layer-preview-Moonlander-d390.webp) |
| Save the exchange on that layer | [Light](views/layer-saved-Moonlander-l1440.webp) | [Dark](views/layer-saved-Moonlander-d1440.webp) | [Light](views/layer-saved-Moonlander-l390.webp) | [Dark](views/layer-saved-Moonlander-d390.webp) |

See [decisions D-699 to D-721](../../../blueprint/14-decision-log.md) for the interaction rules.
