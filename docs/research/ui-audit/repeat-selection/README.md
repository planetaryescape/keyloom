# Repeat an edit and keep the keys you still need

Change a key to R. Select W and E, then choose **Repeat…**. Each card shows the key today, its new action and the finger that reaches it. If W would disappear, choose **Move W first**. Pick its new position on the board. Only **Apply** saves the change.

![A Corne preview with W and E selected, both keys shown before and after, and a choice for each missing letter](corne-390d.png)

## One Undo kept the earlier edit in all 16 checks

I started each run from an isolated sample with automatic sync off. Chromium on a Mac showed both themes at two sizes. The desktop runs used Shift and click. On the phone I opened **Select several keys** and tapped W and E.

| Keyboard | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Corne | [Light](corne-1440l.png) · [Dark](corne-1440d.png) | [Light](corne-390l.png) · [Dark](corne-390d.png) |
| Glove80 | [Light](glove80-1440l.png) · [Dark](glove80-1440d.png) | [Light](glove80-390l.png) · [Dark](glove80-390d.png) |
| MacBook | [Light](macbook-1440l.png) · [Dark](macbook-1440d.png) | [Light](macbook-390l.png) · [Dark](macbook-390d.png) |
| Moonlander | [Light](moonlander-1440l.png) · [Dark](moonlander-1440d.png) | [Light](moonlander-390l.png) · [Dark](moonlander-390d.png) |

On Corne, Glove80 and MacBook, the first change swapped Q and R. Repeating R on W and E would remove both letters. I moved W to the original Q position, then agreed to drop E. On Moonlander the first change put R on Q. Both W and E were still available on Layer 5. Keyloom showed where and required no drops.

| Step | Corne on a phone | Moonlander on desktop |
| --- | --- | --- |
| 0.90.1 | [Selection without Repeat](before-corne-390d.png) | [Selection without Repeat](before-moonlander-1440l.png) |
| Open Repeat | [Selection menu](select-corne-390d.png) | [Selection bar](select-moonlander-1440l.png) |
| Review | [Three keys after moving W](ready-corne-390d.png) | [Two keys](moonlander-1440l.png) |
| Apply | [Four positions pending](saved-corne-390d.png) | [Three positions pending](saved-moonlander-1440l.png) |
| Undo | [Two positions pending](undo-corne-390d.png) | [One position pending](undo-moonlander-1440l.png) |

The earlier Moonlander [save](before-saved.png) marked only Q. [Undo](before-undone.png) lost that mark. With the change, every preview led to one request to save the repeated edit and one request to undo it. I compared the saved revisions. Exactly the intended positions changed. After Undo, every field of the parsed layout matched the revision before Repeat. I also delayed checks while switching between Drop and Keep. An old reply could not enable Apply.

## A prompt over the keyboard hid 15 of 21 keys

At 568 × 320 a [second copy of the prompt](placement.png) covered most of the keys. [The board then shifted](chain.png) under the Left and Right buttons. Now the [prompt stays beside Cancel move](choose.png). Picking [a selected key](refuse.png) or [a position already taken](occupied.png) explains the problem there. All 21 key centres passed a hit test at each of nine steps in the touch run. The top row stayed still.

I put E on a key that still typed Q. The [next choice](new-loss.png) asked where to put Q. I took that move back and chose **Drop E**.

The [smallest preview](small.png) has four separate 44-pixel-high buttons. Scroll to reach the group action. At 844 × 390, compare the [earlier menu](wide-before.png), [new menu](wide-now.png) and [preview](landscape.png). On the MacBook, Cancel move went from [32 pixels](before-cancel.png) to [44 pixels](cancel.png) in landscape.

The same control works in a single key card. I tried to move Q onto itself, cancelled and chose W. Every visible Corne cap stayed within reach in [desktop light](move-1440l.png), [desktop dark](move-1440d.png), [phone light](move-390l.png) and [phone dark](move-390d.png).

## The keyboard alone can complete either move

In the [single key card](from-card.png), Enter on **Move Q first** focused the original key. Right Arrow and Enter chose W. Focus [returned to the choice for W](back-card.png). I chose **Drop W**, saved and undid the edit.

For Repeat, I used the arrow keys and Shift+Space to select W and E. Shift+Tab reached Repeat. Escape closed it and restored focus to Repeat. I reopened it and pressed Enter on **Move W first**. Escape cancelled just the move. The second time I moved W to the left, chose **Drop E** and [reviewed all three changes](kbd-ready.png). Enter [saved them](kbd-saved.png). Control+Z [undid them](kbd-undone.png). Focus stayed on the same physical key as R changed back to W.
