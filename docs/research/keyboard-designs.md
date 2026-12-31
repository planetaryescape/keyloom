# Seven designs help people identify a keyboard

Open **Identify your keyboard by its shape** in the picker. Choose a model or use the arrows to compare designs. Search by name to see a matching design next to the setup options.

| Design | Reference | Identifying feature |
| --- | --- | --- |
| ZSA Voyager | [Voyager Classic](https://www.zsa.io/voyager) | Four rows and two angled thumb keys per half |
| ZSA ErgoDox EZ | [ErgoDox EZ](https://ergodox-ez.com/) | Two tall keys in each six-key thumb cluster |
| Charybdis 4×6 | [Bastard Keyboards](https://bastardkb.com/charybdis/) | Five left thumb keys, three right thumb keys and a right trackball |
| MacBook ISO | [Apple Return keys](https://support.apple.com/en-us/102743) and [UK specifications](https://www.apple.com/uk/macbook-air/specs/) | L-shaped Return and short left Shift |
| MacBook JIS | [Apple Japan](https://www.apple.com/jp/macbook-air/) | Tall Return and language keys beside a short space bar |
| Dygma Defy | [Dygma](https://dygma.com/products/dygma-defy) | Eight thumb keys per half |
| Dygma Raise 2 (ANSI) | [Dygma](https://dygma.com/products/dygma-raise-2) | Four extra keys below the split space bar |

## QMK supplies the key order

The [pinned QMK tree](https://github.com/qmk/qmk_firmware/tree/7a1bbf37c5c07da4ea0a162bb139083a46ef40a1/keyboards) supplies the three reference layouts in `boards/_designs`. To check one, run these commands with an empty scratch directory.

```sh
keyloom --data-dir "$scratch" keyboard detect --search "ZSA Voyager"
keyloom --data-dir "$scratch" keyboard add --candidate qmk:zsa/voyager --home-row 3
keyloom --data-dir "$scratch" boards check "$scratch/boards/local/zsa-voyager"
```

Compare the generated `geometry.json` keys with the reference keys. The other two samples used `qmk:ergodox_ez/base --layout LAYOUT_ergodox` and `qmk:bastardkb/charybdis/4x6/blackpill`. The 56-key Charybdis has two extra left thumb keys, so the check warns about two missing mirror entries. Other key orders and counts keep the generated case.

## Four drawings are visual references only

The MacBook drawings use the existing laptop deck. Apple’s British and Japanese Magic Keyboards supplied additional key proportions. Touch ID is a case detail. The Dygma drawings omit the palm rests. [Bazecor](https://dygma.com/pages/programmable-keyboard) configures both Dygma models. None of these four drawings registers a board, matches a USB device or provides a remapping recipe.

The drawings approximate a top view. The checks covered the picker, QMK derivation and design export in a scratch library. No physical keyboard was tested or flashed.
