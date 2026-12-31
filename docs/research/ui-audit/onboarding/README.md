# A connected keyboard stays visible after removal

We tested the compiled Linux app with synthetic layouts and a simulated Keebart Corne Choc Pro BT. The baseline was [v0.101.0](https://github.com/planetaryescape/keyloom/tree/a903d97fc8af3ec519ae262a148cbcd955b50a29). The main walkthrough used `4041af73`. A separate fixture exercised controller selection, board review and the first config for a custom keyboard. Each walkthrough ran in light and dark themes at 1440 × 900 and 390 × 844.

| Screen | Desktop | Phone |
| --- | --- | --- |
| Removed and connected | [Light](removed--desk-light.webp) · [Dark](removed--desk-dark.webp) | [Light](removed--phone-light.webp) · [Dark](removed--phone-dark.webp) |
| Connected | [Light](connected--desk-light.webp) · [Dark](connected--desk-dark.webp) | [Light](connected--phone-light.webp) · [Dark](connected--phone-dark.webp) |
| Recovered layers | [Light](preview--desk-light.webp) · [Dark](preview--desk-dark.webp) | [Light](preview--phone-light.webp) · [Dark](preview--phone-dark.webp) |
| Open editor | [Light](tools--desk-light.webp) · [Dark](tools--desk-dark.webp) | [Light](tools--phone-light.webp) · [Dark](tools--phone-dark.webp) |
| Optional model | [Light](provider--desk-light.webp) · [Dark](provider--desk-dark.webp) | [Light](provider--phone-light.webp) · [Dark](provider--phone-dark.webp) |

## How we scored setup

Each check earns one point. A partial pass earns half. A misleading core action caps the score at four. An accessibility failure, dead end or untested new screen keeps it below nine. This is a walkthrough score. It does not measure how quickly new users learn the app.

| Check | Baseline | Revised | Evidence |
| --- | ---: | ---: | --- |
| USB status | 0 | 1 | Unplug and reconnect while removed. The marker follows the device. |
| First layout | ½ | 1 | Start with one read action. Open the editor and press Enter on a key. |
| Read and preview | 1 | 1 | Reset instructions and progress lead to a preview. Switch layers and check the keys and limits before saving. |
| Navigation | 0 | 1 | Change the keyboard, choose from 42 saved layouts and return with the same model settings. |
| Optional tools | ½ | 1 | Retry a failed Docker check. The component test skips it for layout-only boards. |
| Provider choice | ½ | 1 | Skip moved from y=1061 to y=192 on the phone. The provider test checks the saved backup choice. |
| Recovery | 0 | 1 | Supersede a read in a second request. Read again. Reject a file variant, then retry without reloading the file. |
| Restore | 1 | 1 | Cancel removal, confirm removal and restore. Config count and layout ID stay the same. Sync stays paused. |
| Keyboard access | ½ | 1 | Follow focus through setup, the dialog, retries and the first key. |
| Layout | 0 | 1 | Check both themes and widths. The first tip leaves the layer controls clear. |
| Total | 4 | 10 | 37 states and three custom keyboard screens in four modes. |

The first revision scored 8. It skipped a heading level and lost focus on import. The next scored 8.5. Closing the dialog after removal and retrying the collection could still leave focus on the page body. All 148 main captures passed the width and axe checks. A separate Corne test then found that changing the controller removed the focused radio button during the next preview. That kept the score at 8.5. We kept the choices in place and disabled review until the matching preview arrived. Arrow keys now change the controller and home row without leaving the group. The three extra screens passed all 12 width and axe checks.

The six failure cases per mode produced the expected HTTP errors. No account, real device write or live provider request was needed.

We used [Nielsen’s usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) for visibility and recovery, [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) for single decisions and Back, and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [WAI dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for focus, reflow and keyboard checks.
