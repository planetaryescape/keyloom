# See a typing problem on the keys before changing a setting

In the Moonlander example, the typist held S for 260 ms. D went down 150 ms into that press. The tap limit was 200 ms. Three times, the keyboard treated S as Option. Replaying those same presses with chordal hold removed all three errors and introduced none. That is a prediction for this exercise. To check the result on a real keyboard, sync the change and type again.

![S and D on the Moonlander beside a chart of their overlap and the predicted result](try-1440l.png)

## Ask uses the saved layout before it needs a recording

On the [earlier MacBook screen](before-ask.png), asking Keyloom to watch typing led nowhere. The keyboard supplies no press and release times. Ask now explains why and offers **Review saved layout**. The sample shows what happens if you press S before you release A. Enter opens the review. **Preview fix** checks the proposed change to A, D and K. I tried that path in all four views. Each preview made one check and no save.

| Saved layout | What Ask showed | 1440 × 900 | 390 × 844 |
| --- | --- | --- | --- |
| MacBook | A can turn into Shift while typing S | [Light](MacBook-1440l.png) · [Dark](MacBook-1440d.png) | [Light](MacBook-390l.png) · [Dark](MacBook-390d.png) |
| MacBook preview | Three keys would change | [Light](fix-1440l.png) · [Dark](fix-1440d.png) | [Light](fix-390l.png) · [Dark](fix-390d.png) |
| Corne | F can turn into Shift while typing G | [Light](Corne-1440l.png) · [Dark](Corne-1440d.png) | [Light](Corne-390l.png) · [Dark](Corne-390d.png) |
| Moonlander | S can turn into Option while typing A | [Light](Moonlander-1440l.png) · [Dark](Moonlander-1440d.png) | [Light](Moonlander-390l.png) · [Dark](Moonlander-390d.png) |
| Glove80 | This build missed [the way back from Magic](../layer-return/README.md). Its warning took priority. | [Light](Glove80-1440l.png) · [Dark](Glove80-1440d.png) | [Light](Glove80-390l.png) · [Dark](Glove80-390d.png) |

I typed **Watch me type and suggest improvements** for the MacBook and **Review my layout** for the other three. None of the 16 examples sent a POST request. On desktop, replaying an example depressed the second key 166 ms after the first. Both keys came back up. Reduced motion left the explanation in place.

## The person chooses when to start

For a supported keyboard, the same typing request opens the [exercise picker](start.png). Only **Start listening** starts a [recording](listening.png). I used a simulated Corne to follow the requests. Stop and loss of focus both ended the recording and requested analysis. Escape cancelled it without analysis.

On a phone, compare the [earlier screen](before-phone.png) with the [saved review](after-phone.png) and [landscape view](landscape.png). I opened and closed the review by touch in 17 combinations of size, theme and keyboard. None started a recording.

## Losing USB leaves the saved review available

On 0.95.1, I asked Keyloom to watch my typing on the Corne sample and selected **Start listening**. I simulated a missing USB connection, then narrowed the window. The [old card](usb-before.png) hid the passage but kept **Try again**. That button sent a second request to start recording.

At `c0bbfc86` I repeated the check on Corne, Glove80 and Moonlander in both themes. All six runs sent one start request. **Review saved layout** opened the findings in all six. I intercepted the requests before they reached a keyboard.

| Corne sample | Light | Dark |
| --- | --- | --- |
| 1440 × 900 | [Exercise and saved review](usb-light-desktop.png) | [Exercise and saved review](usb-dark-desktop.png) |
| 390 × 844 | [Review without recording](usb-light-phone.png) | [Review without recording](usb-dark-phone.png) |

In a [1280 × 624 window](usb-short.png), the first version left only 22 pixels of the 67-pixel review button visible. The whole button now fits. At that size and at 1136 × 507 I edited my passage, narrowed the window and widened it again. **Start listening** used the revised text both times. [The interaction tests](../../../../test/web/lab-start.test.tsx) also check a failed deletion, a held Enter key and a recording ended from another window.

## A setting can reach further than the two keys in the example

I ran the [scripted keyboard](../../../../test/helpers/demo-lab.ts) against the sample Everyday layout. The app analysed the events, proposed the setting and replayed the trace. The outline shows which keys the setting reaches. Opening the list on [desktop](scope-wide.png) or [phone](scope-phone.png) gave 13 bindings on Layer 1 and four on Layer 5.

| Step | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| See the error | [Light](results-1440l.png) · [Dark](results-1440d.png) | [Light](results-390l.png) · [Dark](results-390d.png) |
| Try the fix | [Light](try-1440l.png) · [Dark](try-1440d.png) | [Light](try-390l.png) · [Dark](try-390d.png) |

The [earlier phone preview](before-try.png) covered the keyboard. Now all 36 key centres on the visible half accept a touch at 390 × 844 and [320 × 568](try-small.png). At 568 × 320 and 900 × 610 the [key chooser](chooser.png) handles small targets. I tapped S and the chooser focused S.

In eight touch checks, **Try the fix**, the binding list and **Apply** each measured 44 pixels high. The three shortest portrait or landscape cases needed a scroll to reach **Try the fix**. In every case **Not this** returned focus to **Try the fix** without saving.

On a short desktop window, compare [the earlier results](before-results.png) with [the same exercise at 1280 × 577](results-short.png). The button moved above the fold. At [1024 × 600](try-short.png) all 72 key centres cleared the side panel.

[Apply](applied.png) made one request and changed only `CHORDAL_HOLD` to true in the saved settings. [Undo](undone.png) made one request and restored the entire parsed document.

## The other letters stay legible

I compared the brightest and darkest ink against the median background in the same small box on each original Corne screenshot. These pixel samples measure the change in a rendered key. They do not certify contrast across the app.

| Theme | Earlier replay | New replay |
| --- | --- | --- |
| Light | [P 2.53, F 2.63](before-labels-l.png) | [P 12.09, F 13.68](after-labels-l.png) |
| Dark | [P 3.60, F 3.24](before-labels-d.png) | [P 10.90, F 8.61](after-labels-d.png) |

On that Corne trace, G went down 204 ms into a 296 ms press of F. The G cap moved 861 ms into the 1250 ms slowed replay. With reduced motion the chart showed both times and neither key moved.

These checks used Chromium on macOS, isolated sample layouts, automatic sync off and scripted events. No personal typing, provider or physical keyboard was involved.
