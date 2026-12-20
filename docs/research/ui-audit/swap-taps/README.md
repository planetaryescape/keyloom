# Swap the letters and keep the holds

Select D on the MacBook sample. Type A and hover over **Swap taps**. D and A switch places on the keyboard. Command stays under the same finger and so does Shift. Click once to save both keys. Undo restores both.

![Preview of an A and D exchange on the MacBook with Command and Shift still in place](macbook-d1440.png)

## Both keys had a hold in all 16 checks

The earlier editor at `0149207f` offered this exchange in **0 of 16** cases. In the new editor, **16 of 16** previews led to one save and one Undo. These counts measure whether the editor offers the action on these samples. They say nothing about how fast people learn it.

| Stage | Corne at 390 × 844 | MacBook at 1440 × 900 |
| --- | --- | --- |
| Earlier card | [D changed to A](before-corne-l390.png) | [D changed to A](before-macbook-d1440.png) |
| New card | [Swap taps appears](after-corne-l390.png) | [Swap taps appears](after-macbook-d1440.png) |
| Preview | [A and D exchange places](corne-l390.png) | [A and D exchange places](macbook-d1440.png) |
| Saved | [Both holds stay](saved-corne-l390.png) | [Both holds stay](saved-macbook-d1440.png) |

I compared the saved layout with the original after each change. Only the two tap codes changed. All holds and timing profiles matched. Undo restored the complete parsed layout in every case. One Moonlander symbol had a different JSON escape spelling after Undo.

## Each preview shows where both letters land

I used isolated sample layouts with automatic sync off in Chromium on a Mac. The narrow and wide views used the same data. These checks cover the editor and saved files. No keyboard was flashed.

| Board and taps | Holds kept in place | 1440 × 900 | 390 × 844 |
| --- | --- | --- | --- |
| Corne, D and A | Control and Command | [Light](corne-l1440.png) · [Dark](corne-d1440.png) | [Light](corne-l390.png) · [Dark](corne-d390.png) |
| Glove80, D and A | Control and Command | [Light](glove80-l1440.png) · [Dark](glove80-d1440.png) | [Light](glove80-l390.png) · [Dark](glove80-d390.png) |
| MacBook, D and A | Command and Shift | [Light](macbook-l1440.png) · [Dark](macbook-d1440.png) | [Light](macbook-l390.png) · [Dark](macbook-d390.png) |
| Moonlander, S and F | Option and Command | [Light](moonlander-l1440.png) · [Dark](moonlander-d1440.png) | [Light](moonlander-l390.png) · [Dark](moonlander-d390.png) |

I repeated the 16 saves and undos with D and P. This covers a hold on just one key and the ordinary exchange when neither key has a hold. The CLI also checked, proposed, applied and undid the two-hold edit for all four layouts. The earlier CLI rejected the new operation and left the layout alone.

## An older copy can still undo the edit

I saved a proposal on the sample Corne and linked it to a test conversation. With the first storage format, 0.90.1 failed to list changes, show the proposal, reopen the conversation or undo the applied change. All four succeeded with the [paired assignments](../../../blueprint/02-layout-model.md). I also applied a second proposal in 0.90.1 and undid it with the new CLI. The resulting layout matched the original.

## Ask lets you compare the two outcomes

Type **swap taps on D and P**. Switch between **Taps only** and **Whole keys** to see what happens to Command. Use the arrow keys to change the choice. Confirm the preview to save.

| Choice | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Taps only | [Light](ask-1440-l.png) · [Dark](ask-1440-d.png) | [Light](ask-390-l.png) · [Dark](ask-390-d.png) |
| Whole keys | [Light](whole-1440-l.png) · [Dark](whole-1440-d.png) | [Light](whole-390-l.png) · [Dark](whole-390-d.png) |

I delayed two checks and switched from taps to whole keys and back. The earlier reply arrived first. Save stayed disabled until the check for the current choice finished. Cancelling left both keys unchanged.

## A press previews the change and a separate tap saves it

On an emulated touch screen I [held the button](hold-to-preview.png) for 890 ms. [The preview](touch-preview.png) appeared without a save. Releasing did nothing to the saved layout. A separate tap [saved both keys](touch-saved.png). One tap on Undo brought them back.

With the keyboard alone I reached D, typed P, tabbed to **Swap taps**, pressed Enter and undid the swap. The phone checks in the table used reduced motion. Both letters changed in place.

I paused the 390 ms exchange at 147 ms on [Corne](moving-corne.png), [Glove80](moving-glove80.png), [MacBook](moving-macbook.png) and [Moonlander](moving-moonlander.png). The letter on each cap moved and the hold stayed still. I checked the same two letters on Undo.
