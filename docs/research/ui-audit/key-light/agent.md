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

Settings, History, Library and Combos had no local command matches. Those four screens now open from the message box. The follow-up adds Review and Proposals. The scripted test opens each screen before the first request at 1440 × 900 and 390 × 844 in light and dark themes. It then checks picker focus, selects a key, fills a draft, removes the key and verifies that the words remain. The test runs the real validator and writes only to a temporary database.

Run `bun scripts/refine-journey.ts <output-directory>` on macOS with Chrome installed. The original run produced 46 screenshots. The follow-up produced 58 screenshots and a transcript. The final database contained two superseded proposals, one applied proposal and a decision to put Command–Shift on F16. Two further runs checked what happens to an open question when a user applies a proposal.

The setup tests use fake Codex output. The separate local check opened both pickers with an existing ChatGPT login. It did not sign out or start a new login. The transcript uses a scripted Anthropic adapter. No live model answered and no device received firmware.

## What remains unmeasured

The [remap checks](README.md) cover Home, editing, undo, sync feedback and text measurement. The checks above cover setup, chat and entry to six other screens. They do not score import, a complete typing lab session, review quality, a version restore, firmware delivery, or overall task time. No app-wide 10× result follows from these scores.

## Enter picked the intended action in 28 of 28 examples

I scored the first action Enter would take with no key selected, Main on screen and Colemak available. The target was zero wrong actions. I chose the examples before changing the command matcher. I used the same examples to tune the change, so this measures regression coverage. It does not estimate accuracy for other users.

| Expected action | v0.84.0 at dac5cbf9 | Follow-up |
| --- | ---: | ---: |
| Ask a question | 2/12 | 12/12 |
| Open Review or Proposals | 0/6 | 6/6 |
| Keep existing shortcuts | 10/10 | 10/10 |

The questions were “Why is typing slow?”, “How do I test combos?”, “Can I use Colemak?”, “Why won't Colemak sync?”, “What does typing lab record”, “Does Colemak have combos”, “Test results?”, “Is my typing private?”, “Where is Colemak?”, “Should I switch to Colemak”, “Explain my settings” and “Are my combos reachable?”.

I tried each new destination alone, after “open” and after “show my”. The controls were “typing lab”, “test my home row mods”, “how fast are my fingers”, “open version history”, “settings”, “show library”, “go to combos”, “open Colemak”, “sync Colemak” and “new config”.

Run `bun test test/web/chat-commands.test.ts` for the routing rules. The browser journey above also checks the selected row for “Why is typing slow?” and opens Review and Proposals at both widths in both themes.

## The composer keeps the next action in view

I compared the command panel with v0.84.2 at 7d0f57f3. The reference captures came from the journey at 13bd73c. The chat source matched the release. The journey uses a scripted agent and synthetic Moonlander layout. I scored each task by whether the stated control or information was visible without opening another menu. The target was all six.

| Task | v0.84.2 | Candidate |
| --- | --- | --- |
| Find a Send button beside the draft | No | Yes |
| Start a new conversation from the header | No | Yes |
| Open Review directly from an empty chat | No | Yes |
| Open layout History directly from an empty chat | No | Yes |
| See the F16 change as a pair of keycaps before opening Details | No | Yes |
| Copy the finished answer with a button | No | Yes |

These six tasks measure specific gaps. They do not measure visual taste or prove a tenfold gain. The larger composer initially left only one of three selected-key suggestions fully visible at 390 × 844. The compact row fits all three above the composer with at least 44 pixels per target. The journey checks both themes at 390 and 1440 pixels, exercises Send and Enter, and captures 58 screenshots. Run `bun scripts/refine-journey.ts <output-directory>` to repeat it.

On an isolated Moonlander layout with auto-sync off, I changed W to B. After Apply, the card kept W → B, asked for USB and offered Build and flash. Undo restored W and cleared the action. No keyboard was flashed.

## A custom model server can propose changes

Version 0.85.0 (`6aba131`) offered no custom Chat Completions server. The target for this path was five passing checks. All five passed against a scripted loopback server and a test key store.

1. The agent reads a synthetic Moonlander layout through a streamed function call.
2. It proposes a change and leaves the layout revision intact.
3. A follow-up uses the original URL and model after both defaults change.
4. A truncated stream reports a failure.
5. Changing the base URL keeps the previous key on its own server.

Run `bun test test/agent/openai.test.ts test/cli/provider.test.ts`. These checks measure protocol behavior. They cannot establish how well a particular model advises a user or how polished chat feels.
