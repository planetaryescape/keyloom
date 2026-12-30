# Setup recognises the layout running on a Corne

On 2026-12-30, the installed Linux app identified a physical Keebart Corne Choc Pro BT over USB and displayed its 12-character build code. After “Not now”, choosing the connected Corne reopened the same card. The local database remained empty. The keyboard kept running its existing firmware.

The screenshots use a simulated device and a synthetic build code. The compiled Linux app ran with separate data directories for the two computers.

| Screen | Desktop | Phone |
| --- | --- | --- |
| Setup on the new computer | [Light](setup-1440-light.png) · [Dark](setup-1440-dark.png) | [Light](setup-390-light.png) · [Dark](setup-390-dark.png) |
| Export on the original computer | [Light](export-1440-light.png) · [Dark](export-1440-dark.png) | [Light](export-390-light.png) · [Dark](export-390-dark.png) |

## The imported copy matched both layers

- A synthetic build record pointed to a two-layer layout with 46 keys per layer. From the home screen, **More → Keyboards → Export by code** refused a short code and an unknown code. The matching code downloaded the same JSON document as `keyloom layout export --build`.
- In the empty profile, Tab moved from **Copy** to **Import a layout**. Enter opened the Corne file picker. An unrelated JSON file produced a choice of valid formats. The downloaded file opened in the editor after **Skip to editor**.
- Exporting the imported config and comparing its layout with the original confirmed every binding on both layers. The new profile had one layout, zero builds and zero flashes.

The [editor tests](../../../../test/cli/editor-backend.test.ts) check that a later edit cannot replace the built revision. The [setup tests](../../../../test/web/connected-keyboard.test.tsx) cover a lost connection and conflicting build codes. The [Corne reader](../corne-read/README.md) can also reconstruct the keymap from a supported left half when the original computer is unavailable.
