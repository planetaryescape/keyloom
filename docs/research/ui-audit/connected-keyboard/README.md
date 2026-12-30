# The keyboard list keeps the USB status after “Not now”

On 2026-12-30, the Linux desktop app recognised a physical Keebart Corne Choc Pro BT over USB. The setup card showed “Connected via USB”. After “Not now”, the keyboard list named the Corne below the heading and marked its first row “Connected”. The other Corne model had no label.

The screenshots use a simulated Corne and an empty data directory in the compiled Linux build. The browser used 1440 × 900 and 390 × 844 viewports. The phone screenshots include the content below the fold.

| Screen | Desktop | Phone |
| --- | --- | --- |
| Setup | [Light](setup-1440-light.png) · [Dark](setup-1440-dark.png) | [Light](setup-390-light.png) · [Dark](setup-390-dark.png) |
| After “Not now” | [Light](catalogue-1440-light.png) · [Dark](catalogue-1440-dark.png) | [Light](catalogue-390-light.png) · [Dark](catalogue-390-dark.png) |

## The label follows the USB connection

- After “Not now”, a simulated disconnect removed the label. Reconnecting restored the label and left setup closed.
- From the search box, Tab focused “Corne Choc Pro BT Keebart Connected”. Enter reopened setup.
- Disconnecting with that card open closed it. Reconnecting reopened it.
- When setup opened manually before connection, plugging in the simulated Corne updated the open card.

The [regression tests](../../../../test/web/connected-keyboard.test.tsx) also cover both halves, an interrupted event stream and unknown keyboards. These checks did not test Bluetooth alone, import a layout or write firmware.
