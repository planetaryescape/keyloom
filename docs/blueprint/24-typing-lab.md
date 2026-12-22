# 24: Typing lab: keyloom watches you type and tunes the board to your hands

Source update, 2026-12-21. A recording stops by itself when the passage is finished (v0.97.2). When a layout has two or more analysed sessions, the results compare the newest with an earlier one: misfires, total errors and whether the layout changed (D-737). [S59](../research/spikes/S59.md) recorded a real Moonlander and Glove80 on Apple Silicon on 2026-10-22. Intel Macs and Linux have simulated evidence only.

Source update, 2026-12-20. If the keyboard disconnects, [review the saved layout](../research/ui-audit/typing-review/README.md#losing-usb-leaves-the-saved-review-available) or reconnect it and choose **Start listening**. That button uses the exercise you can see. Retrying a failed load never starts a recording (D-736).

Source update, 2026-12-20. Ask can illustrate a home-row timing risk with two adjacent keys. You can review a saved layout on the MacBook and in the lab when recording is unavailable. **Try the fix** shows when each key went down, how many misfires the change would have prevented or added and which bindings it would affect on each layer. See [the typing examples and phone checks](../research/ui-audit/typing-review/README.md) (D-730).

Source update, 2026-12-15. A finding can open the matching exercise. The board shows which keys to try before you choose **Start listening** (D-725).

Source update, 2026-12-15. Ask opens the passage choice. Start listening begins a session. The prompt follows typing and holds. If keyloom loses a reply it keeps a way to stop and discard the recording (D-704). The replay marks when the next key went down and counts any new misfires beside the ones the change removed (D-707). The QMK emulator uses the same initial delay for the lab and command line (D-708). Earlier sessions can be read or removed without interrupting the listening indicator for a new one (D-713).

Status update, 2026-11-13 round 10 (D-552, D-553): a fix the checks refused says why beside it and offers Type again in place of Apply, and a fix keyloom never proposed (`lab analyse --no-propose`) says so and offers Read it again with fixes; keyloom's catch-all 404 and a Cancel that would fail the same way again offer Restart keyloom, never "deleted in another tab". Status update, 2026-11-12 (D-534, D-535): `not_connected` and `permission_denied` say what to do with **Try again**; a Stop after another tab ended the recording is `not_recording` and offers **Start listening again**; an unexpected failure offers **Restart keyloom**. Status update, 2026-11-12 (D-528): a read-out that stops at Docker answers `docker_unavailable` and shows Build and flash's Docker callout with **Read it again**; any other replay failure is `replay_failed` with **Read it again**, never "internal error". A start refused because a recording runs is `recording_running`, and a failed Cancel says so; both offer **Stop and discard that recording**, which keeps nothing it heard.

Status: capture and analysis built (rung 22 part 1, D-284 to D-289), 2026-10-16; the lab screens and `/api/lab` routes built on a scripted fake keyboard (D-314), 2026-10-16. Deterministic workload CLI evaluation/comparison is built separately (D-470, rung 22a), with opt-in automatic board-review integration added in source by D-473. QMK and ZMK capture own bounded write/close waits (D-446). ZMK capture now persists serial interruption warnings and refuses analysis on the legacy stty/polling transport (24d TS half). The native Rust serial backend and physical S59 serial evidence remain pending; S50/S51 remain unrun hardware runbooks. Since D-495 (2026-11-11), a capture refused because the firmware can't stream offers Sync now and Build and flash, a failed load offers Try again, and the MacBook keyboard doesn't offer the lab. Since D-510, firmware keyloom didn't build offers Build and flash only, macOS's refusal offers Open Input Monitoring settings and Try again, and a failed Apply or delete says why with a way on. Since D-519 (2026-11-11), a keyboard helper that died is replaced on the next Start listening, so the lab offers Try again (`connection_lost`), and an incomplete recording is listed as one that can't be read.

BK: "timings are quite tricky for home row mods and stuff. I'd love a feature where I can set up a key config, then tell the software to listen/watch me type for a bit (you can make a quick typing test or something) and then notice things that go wrong like rolls, typos and timings and stuff and then use that knowledge to make suggestions about what to improve … Maybe we could even create a test that checks how fast each of my fingers is so instead of saying this is your typing speed it can say your typing slows down on keys that you need to press with your index finger or something or most typos come from your pinky."

The native HID candidate continuation (D-427/D-428, 2026-10-21) adds persisted incomplete-recording warnings and refuses analysis before replay for QMK; the 24d TypeScript half now provides the same guarantee for ZMK serial loss on the legacy transport. Analysis also recognizes the unprefixed QMK and ZMK loss warnings saved by older versions, so those sessions are refused before replay too. This does not adopt the Rust serial backend or establish physical S59 behavior. `POST /api/lab/:layoutId/recording` returns 409 with `busy` or `permission_denied` and an actionable message for those typed access refusals; the failure-lifecycle continuation also maps only terminal helper-channel errors to `restart_required`, which the page answers with **Restart keyloom** in the desktop app and the line to run in a terminal (D-521). Neither path retries. Unclassified errors remain 500/internal. CLI refusals use exit 2 with the same stable kind, not an unexpected-bug log. Installed synthetic CLI/PTY journeys cover stop/reopen and helper death; they do not grant native hardware acceptance. See [the candidate evidence](../research/spikes/device-helper-24c.md).

This reverses D-035 ("no keystroke logging in v1") for an explicit, opt-in session that BK starts himself (D-280). Q5 is answered.

## What this is to the person

Home-row mods and layer-taps are a bargain with your own timing. Today the only way to tune them is to guess a number, flash, type for a day and feel whether it got better. The typing lab replaces that with evidence: a few minutes of typing, then a calm read-out of what your hands actually do, and fixes that are proven against your own keystrokes before you apply them.

## The concept: a fitting room

A tailor watches you move, then adjusts the cut. The lab measures in the open, says what it saw in plain words about your fingers, and offers adjustments it has already tried on your recording. It never diagnoses from a single number such as "85 wpm". It doesn't nag. It shows one or two findings that matter, with the evidence one click away.

## How it fits the whole

- **Mental model.** It adds two nouns to board, layer, key and change: a **session** (one recorded stretch of typing) and a **finding** (something that went wrong, with its cause). A suggestion is an ordinary keyloom change, a proposal on the keys, applied and synced the way every change is.
- **Map.** The lab opens from the menu and from ⌘K ("test my home row mods", offered as a command row above "Ask keyloom", D-315). It replaces the stage with the test, then returns to the board with findings drawn on the caps: rose where things went wrong (amber stays "not on the keyboard yet", D-314), with a per-finger heat on the board that shows speed or errors. Proposals reuse the ⌘K proposal card.
- **Journey.**
  1. BK sets a layout and starts a session.
  2. He types a prompted passage, or his own text, for two to five minutes.
  3. keyloom shows findings on the board.
  4. BK clicks a finding to see the rolls that misfired, replayed slowly on the caps.
  5. He picks "Try the fix", and the same recording is replayed with the new setting: "7 of 9 misfires gone, 0 new".
  6. Apply, sync, type again.
- **Across surfaces.** `keyloom lab start|analyse|sessions|delete` on the CLI. The agent gets a `get_typing_findings` tool, aggregated and never raw text, so "my home row mods misfire" in chat uses real evidence.

## Key moments

| Moment | Feel | Interaction |
|---|---|---|
| Starting | Like stepping onto a scale: calm, private | A short line: "keyloom will listen to this keyboard while this screen is open. Nothing leaves this computer." A visible recording light on the board |
| Typing | Unhurried; the text matters, not a timer | The passage sits above the board; keys light as pressed; no score while typing |
| The read-out | "Oh, that's why" | Two or three findings in words ("Your S→D rolls overlap by 40 ms; that's when Option fires"). The board shows per-finger speed as a quiet heat |
| Proof | Confidence before changing anything | "Try the fix" replays the session through the new settings, then shows before and after counts and the misfires that went away |
| Done | Closure, and a reason to come back | Apply, then "Type again in a few days to see if it stuck." It fits D-058's outcome check |

## Capturing what the hands do

A browser typing test only sees what the firmware sends after it decided tap or hold, so the lab can't diagnose timing from the browser alone. It needs physical events: position, press or release, and a millisecond timestamp (D-281).

- **QMK (Moonlander).** keyloom's firmware wrapper already owns a raw-HID command (D-070). A second command turns a key-event stream on for the session: each matrix event with `timer_read32()`, batched into 32-byte reports. It is off by default, and turns itself off after a timeout or when the host disconnects. S50 decides whether it fits beside Oryx's modules and keeps up at typing speed.
- **ZMK (Glove80, Corne).** The `keyloom-zmk` module's USB serial port (D-095) streams `zmk_position_state_changed` events from the central, which sees both halves, with `k_uptime_get()` timestamps. It is off unless the host asks. S51 decides the split latency and ordering. The TypeScript capture lifecycle on the legacy stty/polling transport now classifies serial errors, malformed or incomplete lines, DROP reports, missing OFF replies, and write/close failures as incomplete. Native Rust serial transport and physical S59 serial evidence remain pending.
- **MacBook (kanata).** Keyloom has no raw press and release times for this keyboard. Ask explains the limit and offers to review the saved layout. A browser keypress cannot establish when the firmware decided to tap or hold (D-281).
- **Text.** Alongside the events, the browser records what came out. Comparing the two is what separates a typo (the wrong key pressed) from a misfire (the right keys pressed, the firmware's decision wrong).

QMK and ZMK capture each bound START, keepalive and STOP writes to 750 ms and close to 1250 ms (D-446). These waits sit above the helper's 500 ms write and 1 s close deadlines so its own error can arrive first. Keepalives begin as soon as START is written, because the firmware ends the stream after 3 s without one; finish waits for the single pending keepalive before cleanup, and concurrent finish calls share cleanup, with at most one STOP and one close. A deadline failure makes the recording incomplete. A timeout bounds the host's wait; it does not prove that the underlying operation was cancelled or the connection closed.

A failed start reports its original error first and appends cleanup uncertainty if STOP or close fails or times out. Invalid UTF-8 or an overlong serial line triggers a best-effort STOP before close, while preserving the framing error as the reason the recording ended. The existing ON and OFF reply waits remain two seconds and 500 ms respectively, after their writes settle.

## Analysis

- **Replay.** The physical trace is fed through keyloom's QMK and ZMK emulators with the layout's current settings, and the emulator output is compared with the intended text. Every difference is classified:
  - **Misfire, hold-instead-of-tap:** a roll triggered a modifier.
  - **Misfire, tap-instead-of-hold:** a hold came out as a letter.
  - **Typo:** a different key was physically pressed.
  - **Missed or double key.**
- **Counterfactuals.** The same trace is replayed through candidate settings: tapping term per profile, permissive hold, hold on other key press, chordal hold, flavors, quick-tap and require-prior-idle. Each candidate is scored by misfires removed minus misfires introduced. Only candidates with a clear net gain become suggestions, and each carries its evidence.
- **Per-finger stats** from the board's `fingers` and `hands` data:
  - inter-key time by finger;
  - error rate by finger;
  - same-finger bigrams;
  - roll overlap by finger pair;
  - hold durations on mod-tap keys;
  - where the slowest transitions are.

  All of it is reported in sentences, with a heat view on the board.
- **Passages.** A built-in set chosen to exercise each home-row pair's rolls and holds, plus a finger drill, plus BK's own pasted text.

## Privacy

Sessions start only by BK's action, show a recording indicator, stay in keyloom's local database, and can be deleted. The raw trace never goes to a model provider; the agent sees aggregated findings and short anonymised examples (key names, not text). Passwords never get typed into the lab: the lab tells the person not to, and it stops recording if the focus leaves its own text box.

## Workload tests do not record the user

[D-470](14-decision-log.md#deterministic-workload-evaluation-2026-11-01) adds a different question beside the recorded typing lab: how much physical work does the existing config require to perform a named task? See the [workload CLI reference](10-cli.md#test-a-config-against-a-workload) for the entry point and supported subset.

A task is board-independent text or an exact key/modifier sequence under a declared US host mapping. The planner chooses physical positions on each board separately; the existing firmware emulator checks what that route sends. A route that cannot be established is not proof that the character is missing from the firmware. Unknown and failed tasks stay visible in coverage.

Costs belong to the whole route, not isolated characters. Holding a layer once to type `eee` takes four physical keydowns, while releasing and reopening it for every `e` takes six. A layer-plus-Shift route to braces includes both held controls. These are counts of a witnessed synthetic method, not predictions of speed or comfort. There is no single ergonomic score or cross-board ranking.

Supplied change ops can be compared with the original config in memory. Validation still applies, and a lower action count cannot excuse wrong output or an unassessed task. Comparison does not save a proposal, move the head, start auto-sync or touch a keyboard. Workload text and traces are not sent to a model. D-473 connects the evaluator to [automatic board review](27-board-review.md#test-suggestions-against-your-activities): opt-in activities drive baseline measurement before the model and independent tests of its saved suggestions, including connection-triggered reviews.

Implementation and runtime evidence are recorded in [workload-evaluator.md](../research/workload-evaluator.md). Other host layouts, editor completion and auto-pairing, learned human routes, automatic layout search and Kanata production emulation remain outside this first slice.

## Decisions and spikes

D-280 to D-289 and the screens' D-314, and spikes S50 to S53, are in [14](14-decision-log.md) and [15](15-open-questions.md). The engine is `src/lab/`; the screens are `src/web/lab/` over the `/api/lab` routes (`src/api/lab.ts`); the CLI is `keyloom lab` ([10](10-cli.md)); the agent tool is `get_typing_findings` ([03](03-agent.md)).
