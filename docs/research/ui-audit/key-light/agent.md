# The agent now shows who answers before you send

I checked the local build against the agent and navigation code at `origin/main` (`1262cd92973667155793bf6c376800fb714ac05c`) on 12 December 2026. The baseline screenshot includes the earlier keyboard work. The scripted server lacked the configs and review routes then. Its warning about proposals came from that test setup. I excluded it from the score.

## Seven checks for agent setup and use

Each row is worth one point. The goal is seven passes. A pass measures the stated behaviour. It says nothing about the quality of a live reply.

| Check | Before | Local build |
| --- | --- | --- |
| See the active provider and model before typing | Hidden | Visible |
| Open the model picker from chat in one click | Two clicks | One click |
| Name ChatGPT on the sign-in button | Sign in with Codex | Sign in with ChatGPT |
| Distinguish ChatGPT, an API key and an unknown login | All three said ChatGPT | Three distinct results |
| Selecting one key changes the questions | Same three examples | Explain, reach and conflict questions |
| A suggestion cannot replace typed words | Clicking replaced the draft | Suggestions disappear while typing |
| Review a revised proposal before applying | Pass | Pass |
| Points | 1/7 | 7/7 |

I used the old component logic to score sign-in, key selection and draft replacement. The old and new runs both reached the revised proposal. The first revised phone screen clipped the third prompt at 390 × 844. The second pass fits all three with 44 px targets.

## Four destinations open without a model call

Settings, History, Library and Combos had no local command matches. All four now open from the message box. The scripted test opens each screen before the first request at 1440 × 900 and 390 × 844 in light and dark themes. It then checks picker focus, selects a key, fills a draft, removes the key and verifies that the words remain. The test runs the real validator and writes only to a temporary database.

Run `bun scripts/refine-journey.ts <output-directory>` on macOS with Chrome installed. The run produced 46 screenshots and a transcript. The final database contained two superseded proposals, one applied proposal and a decision to put Command–Shift on F16. Two further runs checked what happens to an open question when a user applies a proposal.

The setup tests use fake Codex output. The separate local check opened both pickers with an existing ChatGPT login. It did not sign out or start a new login. The transcript uses a scripted Anthropic adapter. No live model answered and no device received firmware.

## What remains unmeasured

The [remap checks](README.md) cover Home, editing, undo, sync feedback and text measurement. The checks above cover setup, chat and entry to four other screens. They do not score import, a complete typing lab session, review quality, a version restore, firmware delivery, or overall task time. No app-wide 10× result follows from these scores.
