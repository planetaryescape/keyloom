# 09: Web editor

Source update, 2026-12-20. Copy a key that has a hold. Choose **Paste hold…** in a second key’s card or **Paste hold only…** in a selection. Check the taps and timing, then confirm once. One Undo reverses the entire copy (D-734).

Source update, 2026-12-20. Ask and Board review can [show which two keys get you back to Base](27-board-review.md#return-to-base-with-two-keys). The demonstration uses the current layout and leaves it unchanged (D-733).

Source update, 2026-12-20. [Repeat](../research/ui-audit/repeat-selection/README.md) shows each proposed key and asks how to keep the ones it displaces. [The saved card](../research/ui-audit/key-delivery/README.md) marks the positions still waiting for sync (D-731, D-732).

Source update, 2026-12-15. The saved key keeps Undo and Redo in view. A combo draft survives opening Ask or another key (D-723, D-724).

Source update, 2026-12-15. Ask opens a named edit, a copy or swap preview, Review, Keyboard status or Typing lab locally. It marks matching keys on the board and can show other layers where the edit works. Resizing preserves the open edit or message. The editor follows a saved change until the device confirms it. Both serve paths use the production React runtime (D-702, D-703, D-706, D-709 to D-712, D-714, D-716, D-719 to D-721).

Status update, 2026-11-13 round 11 (D-562, D-563): a failed open-proposals read keeps its code, so a read that fails the same way offers Restart keyloom and a config deleted elsewhere offers **Show your other layouts**; a layer's Delete or conditions change shows Restart keyloom and the log beside a failure no screen planned for, and Delete goes off where it would fail the same way; on a phone the agent's pill rides in the open sheet's bar, not over its Apply; the dev editor serves the configs routes and Restart keyloom by default.

Status update, 2026-11-13 round 10 (D-552, D-553): a failed Apply in Settings, Combos, the tuner and Repeat keeps its code and turns Apply off where pressing it fails the same way; a layout deleted elsewhere offers **Show your other layouts**; the keycode field has a Try again that reads it again; Show the new layout and Show the latest version offer Restart keyloom, not a read that fails for ever; Compare drops its promises for a version that is gone. Status update, 2026-11-13 round 9 (D-546, D-547): the change check keeps its code, so an unexpected answer gets Restart keyloom (and the log for an exception) and a layout deleted elsewhere says so; the editor's archive, restore, undo and go-back toasts, History's compare and Name a version, and Repeat do the same; Update layout refused by keyloom's check says why and offers Hide this. Status update, 2026-11-13 (D-540, D-541): screens keep a failure's code, so the conversation list, decisions and the direct-edit toast offer **Restart keyloom** (the toast through a small dialog) where a Try again would fail the same way; an exception also offers **Show keyloom's log**, or the log's path to copy, or says the log is the terminal; Restart keyloom on a keyloom older than the page says how to restart it by hand. The chat composer, a provider switch, a proposal card, a forgotten priority, an outcome answer and the model choice keep the code too, and every round-8 screen picks its buttons with the one rule in `shell/unexpected.ts` (D-540). Status update, 2026-11-12 (D-534): a failure no screen planned for is coded (`internal`, `not_found`, `unreadable`) and shows keyloom's own words with **Restart keyloom**, plus **Try again** where repeating is safe; the page never shows "keyloom answered 500." or "internal error", and History's 404 offers no Try again. Status update, 2026-11-02: contextual proposal recovery is built (D-480). Status update, 2026-11-11: Build and flash installs Docker and the flash tool from buttons, gives a board keyloom can't flash its file, and its Try again repeats what failed (D-488 to D-491). A Docker that refuses this account shows how to get access instead of a Start button (D-497). Round 2: every Docker state ends at a button (start after a failed first start, Download Docker Desktop after a failed install, Open or Restart the engine app), an install can be cancelled, and the board review's activity tests show the same Docker callout (D-499, D-500). Round 3: a Colima that won't start gets Restart Colima, a running build can be cancelled, a lost poll recovers by itself, and a running install is followed after a reload (D-511). Round 6: a build that fails on a stale shared folder or a stuck container offers Restart {engine} and build again, and a failed build re-read shows Try again (D-529). A direct edit that landed but couldn't be shown says so with Show the new layout (D-530). A Colima on a Mac whose files belong to another account gets Fix Colima's files, which gives the files back as root through macOS's password dialog, running only macOS's own tools, then restarts Colima as the person (D-533). A Colima VM another account runs is said before the password dialog opens, and while a file in `~/.colima` has a second name (found by the fix, until a fix completes, or by the server's own look as the person) readiness and the page leave out Colima's `chown -R` command and say why. Round 7: a build folder the engine doesn't share names the folder with Open Docker Desktop or Colima's guide, a layout keyloom can't write as source offers Go back, a forced restart refused because work runs waits for it and restarts by itself with Cancel restart (closing the dialog also ends the wait), its progress shows in the log tail, and a failed restart points at Build again (D-536). A change applied but not shown keeps a "Not showing the latest version" line until a read works (D-537). Round 8 (D-542, D-543): Build and flash keeps its error's code, so an unexpected answer gets Restart keyloom and a build whose file is gone gets Build again; a full Docker disk is `disk_full`, with **Free Docker's build cache** (build cache only, under the engine lock and D-529's guards) and then Build again; a Moonlander write that timed out says so in the page's words with Try again; a key's check against a moved head says "This layout changed. Showing the latest version…" with **Show the latest version**; the hold picker's own-layer tile says why it is off; and with Colima's command held, a Colima VM another account runs gets Colima's stop on its own, with Copy.

Recovery keeps the source request and its refining question/answer chain, including after reload; it does not substitute a later unrelated message. Proposed cards use current validation to gate every Apply and native-replacement confirmation. Applied and superseded cards show their saved validation rather than replaying non-idempotent operations against today's head.

Proposal recovery (D-480): **Plan a revised proposal** opens a config-owned editable request, using the selected proposal's original request or a labelled saved-intent fallback. A recorded unsaved validation refusal offers the same action without inventing a proposal card. Explicit Send uses ordinary saved chat; preview and Apply remain separate. The existing finding-repair draft owns this request too: another pending request is kept rather than replaced. Home retains unsent edits for the same config; reload retains only the persisted source action. Changed head/source, occupied composer/key drafts and active work block Send. More than 8000 characters requires editing, never silent truncation.

Status update, 2026-10-15: the key panel in [16](16-key-editor.md) replaces the binding editor and the layer and selection interactions below, and [18](18-visual-design.md) replaces the screen layout. The rest of this chapter still holds.

The browser side of `keyloom serve` (D-028). It puts the keyboard picture and the chat side by side, both editing one layout (D-003, D-013). The aim is that BK sees a proposed change on the keyboard before he flashes anything, because the picture is the fastest way to catch a misunderstanding (D-015).

BK pointed to `nickcoutsos/keymap-editor` as "a pretty good editor" to learn from (D-044). Its public source is a 2023 snapshot under MIT. The polished app it's known for is closed, and its author has stopped publishing source. The full reading, with an adopt, adapt or skip verdict for each idea, is in [../research/keymap-editor.md](../research/keymap-editor.md) (`main` at `e7946792`). This document says where each adopted idea lands.

## Screen

```
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│ keyloom   Moonlander ▾  "Daily driver" ▾        rev_01J… (applied 2m ago)   Build  Flash  │
├───────────────────────────────────────────────────────────────┬─────────────────────────┤
│ Layers: [Base] [Numbers] [Symbols] [Nav] [+]   ⧉ dup  ⇅ drag  │ Chat                    │
│                                                               │                         │
│   ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐        ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐  │ You: Some apps want     │
│   │= ││1 ││2 ││3 ││4 ││5 ││  │        │  ││6 ││7 ││8 ││9 ││0 │  │ Option–Option and I…   │
│   └──┘└──┘└──┘└──┘└──┘└──┘└──┘        └──┘└──┘└──┘└──┘└──┘└──┘  │  [Selected: S on Base]  │
│   ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐            ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐  │                         │
│   │A ││S⌥││D⌃││F⌘││G ││  │   …        │  ││H ││J⌘││K⌃││L⌥││; │  │ keyloom: Which layer do │
│   └──┘└──┘└──┘└──┘└──┘└──┘            └──┘└──┘└──┘└──┘└──┘└──┘  │ you hold with the right │
│        …                  ╲ thumbs ╱            …              │ hand?                   │
│                                                               │                         │
│ ── Proposal A: Plain Option on Symbols ─────────────── Apply ─ │ ┌ Proposal A ─────────┐ │
│ changed: Symbols/S   displaced: none   relearn: 0             │ │ gains: Option–Option │ │
│ ⚠ none                                                        │ │ costs: hold Symbols  │ │
│ ── Proposal B: Option–Option macro on combo J+K ────── Apply ─ │ └──────────────────────┘ │
│                                                               │ Remembered: keep BSPC ✕  │
│                                                               │ [ message …        ] ⏎  │
└───────────────────────────────────────────────────────────────┴─────────────────────────┘
```

- **Left: the keyboard.** One layer at a time, with tabs. A key shows its tap label and, for a hold-tap, its hold as a small glyph. `native` bindings show their `label` with a firmware badge (D-024). `transparent` keys show the binding underneath, faded.
- **Right: the chat.** Streaming replies, proposal cards and priority chips (D-021).
- **Header:** board and layout pickers, the head revision, Build and Flash with progress from `/api/events`, and History (versions and revisions, with Go back; a version's Put on keyboard restores its document then syncs, not an old-artifact reflash; D-416).

## Rendering keys

Geometry comes from the board's generated `geometry.json` ([04](04-boards-and-contributions.md#geometryjson-is-generated-from-the-firmware-tree)). Each key is an absolutely positioned element. Its box is `x`, `y`, `w`, `h` times a unit size. Rotation is `rotate(r)` around `(rx, ry)` relative to the key's own origin, through `transform-origin`. The canvas size comes from the bounding polygon of all rotated keys.

This is keymap-editor's model, about 40 lines in `app/src/key-units.js` and `keymap-layout-tools/lib/geometry.js` (MIT). keyloom reimplements it in TypeScript as `src/web/keyboard/geometry.ts`, with an `Adapted from` header. Thumb clusters need no special case, because they're just rotated keys. The same function gives the agent's text grid its rows and columns ([03](03-agent.md#tools)), so the generated `.keymap` and `get_layout` read like the keyboard (keymap-editor's text-table idea, adapted to take rows from geometry).

## Interactions

| Interaction | Behaviour | Source |
|---|---|---|
| Click a key | Toggles it in the selection. The selection is sent with the next chat message (D-012) | keyloom |
| Drag across keys | Selects every key the marquee touches. Also used to choose combo positions and `hold-trigger-key-positions` | keymap-editor's drag-select, adopted |
| Double-click a key, or press Enter with one key selected | Opens the binding editor for that key | Adapted: keymap-editor edits on a single click, but in keyloom a single click selects for chat |
| Binding editor | Kind tabs (Key, Modifier, Hold-tap, Layer, Macro, None, Transparent). The key picker for codes. Modifier toggles beside it, so `Shift+1` is a key with mods, not a macro. For a hold-tap: tap, hold and profile | Modifier toggles, adopted |
| Key picker | Keyboard-first fuzzy search over names, aliases, labels and categories from the generated keycode table ([02](02-layout-model.md#keycode-is-keylooms-own-name-set)). Arrow keys, Enter, Escape, autofocus. A real ARIA listbox | keymap-editor's picker, adopted |
| Why this change | After a binding is chosen, an optional one-line "Why this change?" is sent with the apply. If BK types one, applying writes a decision with it (08, D-052) | keyloom (rung 6) |
| Tune a hold-tap | Selecting a hold-tap key shows its timing profile: tapping term, quick tap, and the firmware's other per-profile options. A scope choice edits the shared profile or gives this key a profile of its own. It goes through the same check and apply as every other change (D-017, D-057) | keyloom (rung 6) |
| Change kind, keep parameters | Switching a hold-tap's profile, or between hold-tap and plain key, keeps the tap and hold values where the kinds match | Adopted (keymap-editor issue #225) |
| Quick assign | With keys selected, "Quick assign" takes typed keystrokes and assigns them to the selected keys in order. The result is one change set, so it undoes as one | Adopted, with undo added |
| Selection bar | A row under the layer tabs says how many keys are selected and on which layer, with Clear selection and Repeat last change. A selected key shows an accent ring, a tint and a tick, so it differs from the current key (outline), a draft (dashed, dot) and a move's landing (dotted) without relying on colour. It works on rotated thumb keys | keyloom (rung 7) |
| Repeat on selection | Applies the last editor change to each selected key as one change set: the same hold with the key's own letter, taking the hold off, or the same binding (D-061). The panel lists every key before and after and the validator's result, and Apply is one change that undoes as one | keyloom (rung 7) |
| Layers | Add, rename, duplicate, drag to reorder, remove. Reorder is safe because references use layer IDs, not indices ([02](02-layout-model.md#conventions)) | Adopted. keymap-editor's index-splice delete is the bug to avoid |

Every editor change goes through the same path as the agent's. The UI builds `ChangeOp[]`, runs `validate` in the browser for instant feedback (`validation` is pure and bundled into the web app, [01](01-architecture.md#modules)), then posts the change set to the server, which validates again and applies. An editor change applies directly when it's valid and has no warnings. If it has warnings, the preview strip shows them and asks for confirmation.

## Proposals

Each proposal from the agent ([03](03-agent.md#the-loop-for-one-message)) shows twice. A card in the chat carries the title, the explanation's first sentence, the number of keys that change and the cost, with the keys, gains and the rest of the reasoning behind Details (D-456, D-457). A strip under the keyboard carries the changed, displaced and dropped functions, the relearn count, warnings and reminders ([07](07-change-validation.md)).

- Hovering a proposal highlights its changed keys on the keyboard, and shows displaced functions with an arrow to their new home.
- "Preview" switches the keyboard to the proposed document, with a banner showing it isn't applied. Comparing alternatives is a toggle between them, for groups stored before D-452; a new proposal is one card and a revision replaces it.
- "Apply" applies it. The new revision appears, and the proposal's siblings are marked superseded. Apply never builds or flashes. Build and Flash stay separate buttons, so nothing touches the keyboard without a deliberate click.

## Decisions view

The decisions view lists the layout's decisions, as described in [08](08-decision-memory.md#inspecting-and-correcting). It sits in the chat panel beside History (D-059). Active decisions come first, with replaced ones folded away. Hovering a decision highlights the keys it covers and shows their layer. Each can be edited, retired, or opened at the conversation it came from. A previewed proposal that touches a remembered key shows the stored reason in the card, in a strip under the board, and as a mark on the keys.

## What keymap-editor does that keyloom doesn't

From the research verdicts:

- **Hosting.** It uses a GitHub App and keeps the user's OAuth token on a hosted backend. keyloom is local (D-028).
- **Builds.** It leaves builds to GitHub Actions. keyloom builds and flashes locally ([05](05-firmware-qmk.md), [06](06-firmware-zmk.md)).
- **Source files.** It edits the user's file in place and reformats it, and its issues show it dropping and reordering includes. keyloom generates deterministic files and keeps what it doesn't model as passthrough.
- **Unsaved-changes warning.** It warns before closing with unsaved edits. Every keyloom edit is already a saved revision.
- **Undo.** It has none.
- **Warnings.** Its warnings check names and syntax. keyloom's validator checks that nothing becomes unreachable. Two of its checks become validator warnings: identifiers that clash with ZMK names, and macros that look like typed passwords, which macro text shouldn't contain ([07](07-change-validation.md#warnings)).

## Stack

React with plain CSS modules, served through Bun's HTML imports, and no component library. The interface is one canvas, one chat and a few dialogs. Icons come from `lucide-react`. There are no emoji in the UI, per BK's rule. Server state is fetched with `fetch` and kept fresh by the SSE `layout.updated` event, with no client-side cache library in v1. The chat stream is rendered as it arrives.
