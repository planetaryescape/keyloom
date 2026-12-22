# Copy a hold without changing the letter

On the Corne sample, D types D and acts as Left Control when held. Ask **Copy D’s hold to W**. The preview shows which key gets the hold and the delay it will share with D. Choose **Copy hold**. Tap W for W, or hold it for Left Control. D still works as before.

![The Corne preview shows the 280 ms delay on D and the new Control label on W. Not now has focus.](ask.png)

## One Undo restores both keys

You can also copy D from its key card, select W and E and choose **Paste hold only…**. Check both letters before saving. If a key would lose an action, the preview names it. A tap dance or a custom firmware action needs its own editor.

![The Corne preview fits both changes and the confirmation on a 568 × 320 screen.](two-keys.png)

## W shows the new hold on its front edge

In an early build at 390 × 844, the MacBook sample hid all six hold labels after saving. The receipt showed W twice. Moving the letter up inside the key made room for all six labels. With motion on, the hold travels to W and the letter stays put. With reduced motion the label appears in place.

| Before | After |
| --- | --- |
| ![W has no hold label.](deck-before.png) | ![W shows Command on the board and in the receipt.](deck-after.png) |

## The layer buttons no longer cover the thumb keys

At 480 × 320, we checked the centre of every visible key on each of the four samples. All 135 were clear. Each save left the Undo and sync buttons at least 44 pixels tall. On a screen with a mouse and touch, the [first tap after a hover](../../../../test/web/touch-chooser.test.tsx) opens the chooser for small keys.

| Before | After saving |
| --- | --- |
| ![The lower rows on the Glove80 sit behind the layers.](landscape-before.png) | ![The Glove80, its thumb cluster, the change and three layers fit together.](landscape-saved.png) |

## The first tap after a mouse hover opens the chooser

In a 540 × 320 Chrome check, we hovered over D and tapped it using touch input. Chrome sent both `pointerdown` and `pointerup` to the D button, then sent `click` to the shared touch target. The first tap used to do nothing. After the fix it opened the chooser with D in focus. The next tap opened D’s key card. We captured this check before widening the keyboard on short screens.

![D has focus in the MacBook key chooser after one tap.](hybrid-chooser.png)

## What passed on sample layouts

- In 0.93.0, none of [six requests](../../../../test/web/copy-hold.test.ts) opened a local hold preview. During development all six worked in each of the [16 cases](../README.md#each-edit-should-work-in-all-16-cases). Use F as the source on Moonlander and D on the other boards.
- One save from Ask and one from the key card in each case gave 32 saves. All 32 changed only the intended hold and its timing profile. Every Undo restored the full layout. A final ten runs covered short screens, two destinations, motion and keyboard navigation. On both keyboard runs **Not now** had focus, Tab reached **Copy hold** and Command-Z reversed the edit.
- The CLI changed W and E in four sample layouts. We checked ten generated files across ZMK, QMK and Kanata. Undo restored the original output apart from revision markers.
- Both 0.93.0 and 0.94.0 opened, applied and undid a new proposal on each sample. Both refused it after a change to the source key, its timing profile or the inherited delay. A separate swap of E and R still allowed the copy to W. Undo left that swap in place.
- Keyloom refused a stale copy when a [swap changed the profile it used](../../../../test/layout/stale.test.ts) and that profile had changed since the preview. It also refused the copy when an inherited QMK tapping term changed. Neither attempt wrote anything.

Automatic sync was off. These checks cover the saved layout and generated files. A physical keyboard still needs a separate check.
