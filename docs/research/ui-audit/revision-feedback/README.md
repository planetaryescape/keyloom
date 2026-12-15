# All 30 edits kept the saved key in view

On the sample Moonlander, tab to Esc, press Right, Down and Enter to open Q. Press R and Enter to change it. Ctrl+Z, Ctrl+Shift+Z and Ctrl+Z took the same key through Q, R and back to Q. The keyboard stayed disconnected.

## The same tasks ran on 0.88.0 and the packaged editor

The checks used the installed [0.88.0](https://github.com/planetaryescape/keyloom/releases/tag/v0.88.0) and the Apple Silicon binary built from `87588b50`. Each had a separate sample library with automatic sync off. Each count covers the same inputs on both builds.

| Check | 0.88.0 | 87588b50 |
| --- | ---: | ---: |
| Saved key clipped in 30 edits | 7 | 0 |
| Modifiers clipped after saving | 6 | 0 |
| Original binding restored by Undo | 30 | 30 |
| Local shortcut previews offered in 48 requests | 0 | 48 |
| Review offered in 32 requests | 0 | 32 |
| Typing lab offered for 80 messages with extra conditions | 6 | 0 |
| Correct local lookup result in 80 requests | 0 | 80 |

The editor check changed Q, S with Option on hold, and Backspace to R at ten window sizes from 320 × 568 to 1440 × 900. It checked the open key, draft, save and Undo. At 568 × 320, scroll for the extra tap actions. The main controls stayed in reach. All 41 contrast tests passed, including non-text contrast.

Ask received 141 prompts per layout on Moonlander, Glove80, Corne and MacBook. The check read the next action without submitting a message. It compared 66 matches and 14 missing actions with the saved layouts. Of 24 requests for typing help, 18 offered practice and six explained why recording was unavailable. None started a recording.

## The light follows the saved revision

The writing and confirmation views use simulated keyboard reports. A report for an earlier revision lit neither swapped key. The matching report lit both. The label beside Undo distinguishes a local save from a confirmed write. These checks used Chromium and emulated touch. They cover neither device firmware nor physical key presses.

| Screen | 1440 × 900 | 1440 × 900 | 390 × 844 | 390 × 844 |
| --- | --- | --- | --- | --- |
| Moonlander | [Dark](views/board-d1440.webp) | [Light](views/board-l1440.webp) | [Dark](views/board-d390.webp) | [Light](views/board-l390.webp) |
| S with Option on hold | [Dark](views/key-d1440.webp) | [Light](views/key-l1440.webp) | [Dark](views/key-d390.webp) | [Light](views/key-l390.webp) |
| Change the tap to R | [Dark](views/edit-d1440.webp) | [Light](views/edit-l1440.webp) | [Dark](views/edit-d390.webp) | [Light](views/edit-l390.webp) |
| Save with the board disconnected | [Dark](views/saved-d1440.webp) | [Light](views/saved-l1440.webp) | [Dark](views/saved-d390.webp) | [Light](views/saved-l390.webp) |
| Keep F16 by swapping | [Dark](views/swap-d1440.webp) | [Light](views/swap-l1440.webp) | [Dark](views/swap-d390.webp) | [Light](views/swap-l390.webp) |
| Write both keys (simulated) | [Dark](views/writing-d1440.webp) | [Light](views/writing-l1440.webp) | [Dark](views/writing-d390.webp) | [Light](views/writing-l390.webp) |
| Confirm both keys (simulated) | [Dark](views/verified-d1440.webp) | [Light](views/verified-l1440.webp) | [Dark](views/verified-d390.webp) | [Light](views/verified-l390.webp) |
| Choose two keys for Esc | [Dark](views/combo-d1440.webp) | [Light](views/combo-l1440.webp) | [Dark](views/combo-d390.webp) | [Light](views/combo-l390.webp) |
| Save the combo | [Dark](views/pressed-d1440.webp) | [Light](views/pressed-l1440.webp) | [Dark](views/pressed-d390.webp) | [Light](views/pressed-l390.webp) |
| Open Ask | [Dark](views/ask-d1440.webp) | [Light](views/ask-l1440.webp) | [Dark](views/ask-d390.webp) | [Light](views/ask-l390.webp) |
| Preview a shortcut | [Dark](views/shortcut-d1440.webp) | [Light](views/shortcut-l1440.webp) | [Dark](views/shortcut-d390.webp) | [Light](views/shortcut-l390.webp) |
| Find Left Arrow | [Dark](views/find-d1440.webp) | [Light](views/find-l1440.webp) | [Dark](views/find-d390.webp) | [Light](views/find-l390.webp) |
| Check the Corne layout | [Dark](views/review-d1440.webp) | [Light](views/review-l1440.webp) | [Dark](views/review-d390.webp) | [Light](views/review-l390.webp) |
| Choose an exercise or see where to record | [Dark](views/lab-d1440.webp) | [Light](views/lab-l1440.webp) | [Dark](views/lab-d390.webp) | [Light](views/lab-l390.webp) |

At 768 × 1024, the two small MacBook arrow keys opened together. Both targets could be tapped independently in the [dark](views/closeup-d768.webp) and [light](views/closeup-l768.webp) views.
