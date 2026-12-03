# The MacBook's up and down arrows are under 24 px tall on a phone

Found in design loop round 2 (2026-12-03), left after D-681.

Status: fixed in `6d539f17` (D-687, design loop round 3). On a touch screen the two arrows share one 35 by 35 px target that opens a chooser with a 44 px button per key. Measured in Chrome at 390×844, touch emulated, against a scratch serve: the shared target is 35 × 35 px; the chooser's buttons are 44 px tall; choosing "Sends Down" opens the card on key 76.

On a 390 px phone the MacBook now shows two halves (D-681). Its keys draw at 30 px (left half) and 34.6 px (right half). The up and down arrows are half a key tall, stacked, so they draw at 15.6 px by 34.6 px. Measured in Chrome at 390×844 against a scratch serve: the right half's smallest key side is 15.6 px and its median is 34.6 px.

WCAG 2.2 SC 2.5.8 asks for 24 by 24 px, or enough space that a 24 px circle on each small target touches no other target. For the arrows that needs a unit of 58.5 px for the size, or 48 px for the spacing. The right half fits at 38 px.

## Chosen direction for round 3

On touch, adjacent keys under 24 px share one target of at least 24 px. That target opens a small chooser that names each key. Round 3 of the design loop built this (D-687).

Not chosen:
- Let the down arrow's hit area reach into the deck below it. The up arrow has the right Shift directly above it, so it can't grow.
- Show the arrow cluster as a third view on a phone.
