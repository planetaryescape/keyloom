# Design loop round 1: screenshots of the changed states

Status: taken on 2026-12-02 from branch `design/r1-fixes` (head `2dca6059`; the MacBook popover shots after `30e643f8`). The data is synthetic: the published Oryx sample (`test/fixtures/oryx/synchronized`), the Glove80 template and Corne fixtures, and the synthetic Karabiner file, imported into a scratch data directory. keyloom served them on Linux with `--provider anthropic` and no key. No model call, firmware build or keyboard was involved.

The main states are at 1440×900 and 390×844, in light and dark (`--desk-light`, `--desk-dark`, `--phone-light`, `--phone-dark`). The more-menu state (`r1-14-more-menu`) has desk captures only.

| Files | Shows | Finding and decision |
|---|---|---|
| `01-pegboard--*` | Boards fill their cells and sit on their ledges; a config named after its board prints once | R1-10 (D-674), R1-12 (D-679) |
| `02-moonlander--*` | "Layer 1" first; the thumb cap prints "L4 / hold" without overprint; a whole half fits a phone | R1-04 (D-669), R1-01 (D-676), R1-03 (D-675) |
| `18-review--*` | "Not looked over yet", one lead, "Look it over now" as the only primary, typing tasks in a disclosure | R1-02, R1-05 (D-670) |
| `13-keyboards--*` | Rows show name, config count and "Viewing"; no board ids; one guide line | R1-06 (D-671) |
| `26-macbook-sync--*` | "Needs a Mac", with no kanata steps or auto-apply, on a server that isn't macOS | R1-08, R1-09 (D-673) |
| `30-firstrun--*` | No header "Manage keyboards"; the contribution line sits under the list | R1-17 (D-679) |
| `15-ask-nomodel--*` | "This keyloom uses Anthropic only." | R1-18 (D-679) |
| `r1-14-more-menu--desk-*` | A disabled Redo says why under its label | R1-14 (D-679) |
| `r1-16-outage-back--*` | After a restart on a new link, the key card says what the banner says, and the undo note steps aside | R1-16, R1-19 (D-678) |

The axe sweep (WCAG 2.2 AA and best practice, 38 surfaces, 140 runs: 32 surfaces in all four modes, and 6 in the two modes they exist in, the desk-only History, Library, Inspect and combos-strip states in desk light and dark and the phone History and Library states in phone light and dark) found 0 violations on `2dca6059`, and 0 again on `30e643f8` for the sync surfaces.
