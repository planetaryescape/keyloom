# The left Corne half returned both halves’ key assignments

On 2026-12-30 a Keebart Corne Choc Pro BT on Linux entered its bootloader by USB. Two reads of `CURRENT.UF2` matched. After a single reset, the keyboard returned with the same USB build code and a keyboard input device. The test left both halves’ firmware unchanged.

The reader decoded five layers of 46 positions, eight combos, the encoder actions and the left half’s colours. A local build of the reconstructed layout succeeded for both halves. Reading its left image returned the same layout, including the hold-tap flags and the native ZMK behaviours. The original firmware and layout stayed private.

The left image cannot tell us the right half’s per-key colours. The reader does not recover edit history, unused definitions or the original firmware settings. Files from an unsupported build can fail the structural checks even if the USB code matches.

## Setup waits for the drive and previews before saving

These captures use the compiled Linux app, a simulated USB device and a separate two-layer test build. The left drive appeared after the serial fallback. The library stayed empty until **Save layout**. Saving created one local config. A comparison by layer name matched all 92 key actions and the three-key combo.

The progress capture pauses delivery at 41% of the actual file. The stream then reached 100%, checked the layout and showed the preview. An interrupted request showed the retry action when the deadline expired. After saving, **Change** returned to the connected Corne. Choosing a blank layout and then the saved layout left two configs, zero builds and zero flashes.

| Step | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Read from the keyboard | [Light](setup-1440-light.png) · [Dark](setup-1440-dark.png) | [Light](setup-390-light.png) · [Dark](setup-390-dark.png) |
| Use reset when serial access is unavailable | [Light](reset-1440-light.png) · [Dark](reset-1440-dark.png) | [Light](reset-390-light.png) · [Dark](reset-390-dark.png) |
| Read the layout | [Light](reading-1440-light.png) · [Dark](reading-1440-dark.png) | [Light](reading-390-light.png) · [Dark](reading-390-dark.png) |
| Review the recovered layout | [Light](preview-1440-light.png) · [Dark](preview-1440-dark.png) | [Light](preview-390-light.png) · [Dark](preview-390-dark.png) |
| Review the keyboard and layout on Linux | [Light](finish-1440-light.png) · [Dark](finish-1440-dark.png) | [Light](finish-390-light.png) · [Dark](finish-390-dark.png) |
| Return to step one | [Light](return-1440-light.png) · [Dark](return-1440-dark.png) | [Light](return-390-light.png) · [Dark](return-390-dark.png) |
