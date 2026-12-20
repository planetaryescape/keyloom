# Hold Space and tap 3 to leave Magic on the Glove80 sample

There are two Space keys. Holding the one on the right opens Magic. The way back starts on the left thumb. Keyloom used to say there was no way back.

![The left thumb Space key and the number 3 marked in order on the keyboard and in Board review](show-1440d.png)

## Eight ways to ask got the same two keys

In [0.91.0](https://github.com/planetaryescape/keyloom/releases/tag/v0.91.0), all eight questions led to chat setup. With the same sample and no provider, the local answer appeared for all eight in each view below. I saw no POST requests during these checks.

| View | Ask | Board review |
| --- | --- | --- |
| 1440 × 900, light | [Answer](ask-1440l.png) | [Play the steps](show-1440l.png) |
| 1440 × 900, dark | [Answer](ask-1440d.png) | [Play the steps](show-1440d.png) |
| 390 × 844, light | [Answer](ask-390l.png) | [Show both keys](show-390l.png) |
| 390 × 844, dark | [Answer](ask-390d.png) | [Play the steps](show-390d.png) |

I tried “How do I get back from Magic?”, “How do I leave Layer Magic?”, “How do I get back to Base from Magic?”, “I'm stuck on Magic”, “How do I exit the Magic layer?”, “Get me out of Magic”, “How do I turn off Layer Magic?” and “How do I return to Base from the Magic layer?”

## Short screens exposed two problems

I captured the four pairs above in Chromium on a Mac with the first integrated guide at `f00128e0`. I opened Ask, typed each question and pressed Enter on desktop or tapped the answer on a phone. The answer put focus on the guide button. The animation held the first key down while the second moved. Reduced motion marked both keys without animating them. Escape cleared the marks on desktop. They cleared on their own on touch.

On a 568 × 320 screen, the button [started at y = 410](landscape-first.png), below the screen. The [shorter panel](landscape.png) put all 44 pixels within reach, from y = 245 to 289. The first [320 × 568 view](portrait-first.png) still cut into the thumb cluster. That led to a shorter caption and compact Space and Home legends.

## Both keys fit after the change

I checked the guide again at `2474c410` in one Chromium tab. The [320 × 568 portrait view](portrait.png) now shows the whole thumb cluster and the button, which runs from y = 497 to 541. At [480 × 320](small-wide.png), the button runs from y = 262 to 306. In all 12 Glove80 views, I could reach every visible key at its centre. Only the left half was on screen in the smaller views.

I also [used the keyboard alone](by-keyboard.png). Tab and Enter opened the Glove80. Command K opened Ask. I typed the question and pressed Enter to open the guide, then Enter again to show the keys. Escape cleared both marks. I repeated the question on Corne, Moonlander and MacBook at 1440 × 900 and 390 × 844 in both themes. None of those 12 checks offered the Glove80 route.

## The order matters

This is a prediction for the [sample layout](../../../../test/fixtures/zmk/layout-editor-style/Sample.keymap#L113-L144). Start with all keys up and only Magic active over Base.

1. Hold the left thumb Space key for over 200 ms. At position 54, Magic passes the press to `&lt 1 SPACE` on Base. The [layer tap](https://zmk.dev/docs/keymaps/behaviors/layers#layer-tap) turns on Nav.
2. Keep holding Space and tap 3. Magic is transparent there too. Position 13 on Nav switches to Base with `&to 0`.
3. Release Space. The extra layer is already off.

The number 2 next to 3 toggles Magic on Nav. Pressing 2 and 3 together can trigger the Escape [combo](../../../../test/fixtures/zmk/layout-editor-style/Sample.keymap#L86-L94). The guide uses 3 on its own while Space is down.

I checked the generated keymap against the firmware [pinned for the Glove80](../../../../boards/moergo/glove80/board.json). The relevant code sets the [hold threshold](https://github.com/moergo-sc/zmk/blob/ce69e85f585c724142aae37ddf8a7e019ff19e93/app/dts/behaviors/layer_tap.dtsi), [checks active layers from the top down](https://github.com/moergo-sc/zmk/blob/ce69e85f585c724142aae37ddf8a7e019ff19e93/app/src/keymap.c#L707-L738) and [switches to one layer](https://github.com/moergo-sc/zmk/blob/ce69e85f585c724142aae37ddf8a7e019ff19e93/app/src/keymap.c#L214-L220). I used an isolated copy with automatic sync off. I did not try this on a physical keyboard.

## The warning stays useful when a layout changes

[Validation tests](../../../../test/validation/layer-return.test.ts) cover an intercepted key, a hold that participates in a combo, custom timing rules and conditional layers. When the route is uncertain, the user gets the direct return warning without a sequence to try.

[Reading an older review](../../../../test/app/return-review.test.ts) preserves the warning's identity, dismissal and revision. Blocking the number key in a later revision removes the advice from the current local check. The CLI command `keyloom --format table review show Writing` names the hand, finger and row for both keys.
