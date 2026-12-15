# 25: Configs and versions

Source update, 2026-12-15. History keeps the side and the name of a single modifier on both a remap and a swap. Older revisions use the same display names. The stored text stays intact (D-719).

Status update, 2026-11-13 round 11 (D-562): a config list keyloom couldn't read says so in the switcher with **Read them again** (or Restart keyloom), and Archive is off with its reason until the list is read.

Status: model, sync, CLI, API and agent built (rung 23 part 1); screens built on fake keyboards (D-315); a blank config starts from the firmware's default keymap where there is one and a config can be made from a file (D-370, D-371), 2026-10-17. Reversible keyboard collection removal and restore shipped in v0.69.0 (D-476), 2026-11-02; checked with fake devices and the installed CLI against scratch data. Since D-510 (2026-11-11), a refused put-on shows its fix in the confirm, and the config on its keyboard isn't offered for archiving on the mismatch page. Since D-532 (2026-11-12), an import or new config refused for a removed keyboard offers Restore {board} and then does it again, and a keyloom export dropped on another board's card offers to import it as that board's config. Source baseline: origin/main after v0.25.0. Round 9 (D-551, 2026-11-13): the config dialogs keep a failure's code, offer Restart keyloom for a failure no screen planned for, and turn their confirm off when it would fail the same way again. Round 10 (D-556): Restart keyloom is the primary button beside a confirm that went off, the mismatch page's Go back and Archive go off after an answer that fails the same way again, the import card's Read it from this Mac and Start blank do too, and a tall config dialog fits a phone's screen.

BK: "I would like this app to keep multiple versions of my layout and version history just like oryx does so if i change something an use it for a week and don't like it I can go bto a past version or maybe I want a steno config and a qwerty config and a colemac config and I don't want to use layers for that, then I can keep layout configs that are different".

## Starting point before rung 23

- Every change was already a revision, and History could go back to it (D-170). The earlier "flash this revision" design is superseded by D-416, not an old-artifact action in today's History.
- A board can already hold several layouts.
- **The gap then:** the sync engine picked the most recently edited layout for a board, so editing a second config could put it on the keyboard. Rung 23 replaced that rule with the stored active config and added copying; this is historical motivation, not the current sync behavior.

## Configs

- **A config is a layout** (no new entity). The UI and CLI call it a config, because that's BK's word.
- **Each board has exactly one config on the keyboard** (D-300). Only that config auto-syncs. Editing any other config never touches the keyboard.
- **Collection membership is separate** (D-476). Remove a keyboard through Manage keyboards or `keyboard remove <board>` without deleting its configs or bypassing the current-config archive guard. Restore preserves history and leaves syncing paused; neither action rewrites firmware.
- **"Put this config on my Moonlander"** makes a config the one on the keyboard. It's an explicit action: one sync, with the usual flash confirmation the first time.
- **New config:**
  - from the current config, as a copy of its head revision, with the history starting there and a "copied from" link;
  - from any version;
  - from blank (the board's default keymap);
  - from an import.
- **Rename and archive.** An archived config is hidden but kept, and can be restored. Deleting is a second step, with the config's name typed.

## Versions

- **A version is a revision that went onto the keyboard,** recorded automatically when a flash verifies the exact build marker (D-482). Sync and standalone Build & Flash both record it. A successful write without readback is explicitly unverified and does not become a version. It carries:
  - when it went on;
  - how long it stayed on (until the next version replaced it);
  - an optional name BK gives it ("before the HRM tweak").
- **Naming without flashing.** BK can also name any revision as a version.
- **History shows versions as milestones.** The revisions between two versions fold under the later one. From a version:
  - **Go back:** a new revision restoring it (D-170's mechanism).
  - **Compare with now:** the differences drawn on the board, like a proposal preview.
  - **Put on keyboard:** one confirmation covers restoring that document as a new head first, then syncing it (or selecting this config and syncing). It does not reflash the old build artifact, and Go back alone can also trigger a running server's auto-sync for an active config (D-416).
  - **New config from here.**

## How it fits the whole

- **Nouns.** Board → config → layer → key. A change and a version are moments in a config's history.
- **Map.** The top bar shows the board; the caption under it shows the config ("Config QWERTY ▾", D-315), and its menu lists that board's configs, the one on the keyboard first and marked green, with New, Rename and Archive. History is one click away (C/H/L controls).
- **Journeys.**
  - Try a change for a week: edit, apply (a version is recorded when the running build is verified), and later History → that version → Go back.
  - Switch to Colemak for the day: config menu → Colemak → "Put on my Moonlander".
  - Start a steno config: New config → from blank, or import.
- **Across surfaces.**
  - `keyloom config list|new|rename|archive|use <config>`.
  - `keyloom version list|name|restore|compare`.
  - Sync status names the config on each keyboard.
  - The agent's `list_layouts` says which config is on the keyboard.

## Key moments

| Moment | Feel | Interaction |
|---|---|---|
| Switching configs to edit | Safe: nothing changes on the keyboard | The top bar says "Editing Colemak · QWERTY is on your Moonlander" until it's put on |
| Putting a config on the keyboard | Deliberate | One confirm, then the same press-and-sync moment as Apply |
| Going back a week | Relief | The version timeline shows what changed since, drawn on the board, before going back |

## What is built

- **Model.** `board_config` names the config on each keyboard; `versions` holds the revisions that went on a keyboard or were named; `layouts` gains `archived_at` and `copied_from_*` (D-302 for the migration).
- **Sync.** The engine tracks the stored config only. A manual `sync` of another config is refused, `config use` stores the choice after the usual checks and syncs once, and a switch in the middle of a sync stops a build and checks again right before the flash (D-303, D-304). A keyboard running another config of the board reads "behind: other_config" and auto-sync leaves it.
- **Versions.** Written in the transaction that finishes a verified sync or standalone flash (D-307, D-482). History is `versions` with the revisions between two folded under the later one, plus the revisions newer than the newest version as `pending`. Offline sync state uses the latest verified version, not only the latest Sync run. Restore is the go-back path; compare is a key-by-key diff (D-309).
- **Surfaces.** CLI in [10](10-cli.md#config-and-version-keep-several-layouts-per-board-and-go-back-to-old-ones); routes in [01](01-architecture.md) and `src/api/configs.ts`; the agent's `list_layouts` marks the config on each keyboard and its prompt says a "Colemak config" is a new config, which it tells BK how to make.

## Blank and from a file

- **Blank** (D-370, replacing the empty start of D-306). `keyloom config new <name> --blank --board B`, `POST /api/configs` with `from: "blank"` and the New config dialog's Blank read the board's default keymap from its pinned firmware tree: QMK's `keymaps/default` (`keymap.c`, else `keymap.json`), the ZMK shield's own `.keymap`, or for the Glove80 MoErgo's template keymap. It is fetched like `boards geometry` reads a layout, kept by SHA in the cache folder, and read by the importer for that firmware (`src/app/default-keymap.ts`). With none, or none that fits the board, the config starts as the empty Base layer, and the reason is in its first revision's summary, the CLI's note and the API's `note`. A software remapper starts as the identity map with no lookup.
- **From a file** (D-371). `keyloom config new <name> --from import <file> --board B` and `POST /api/configs` with `from: "import"` (the file as base64 with its name) run the importers `keyloom import` runs, with the config's name. The New config dialog's "A file" hands over to the import screen, which posts to `POST /api/import`: the same importers and the same use case underneath. A taken name is refused before anything is read.
- **Putting it on the keyboard** is `config use`, unchanged: a config from a file or a default keymap is like any other config (the board's first becomes its config; a later one waits).
- The Moonlander's `keymaps/default` at the pinned SHA names its layers with an enum (`[BASE]`); the QMK importer reads that since D-375, so a blank Moonlander config gets BASE, SYMB and MDIA (checked against GitHub on 2026-10-17, as are the Corne and the Glove80). Tests use fixtures and never the network.

## Not built yet

- A default keymap for a QMK `community_layouts` board or a ZMK board without a shield file of its own name: they fall back to the empty Base layer with the reason.

## Decisions

D-300 and D-301 are in [14](14-decision-log.md), with D-302 to D-309 for the build and D-315 for the screens: the caption's "Config ▾" switcher, the editing line, History as versions, compare on the board, and putting a version on the keyboard as a restore followed by a sync; D-316 for compare in words and deleting an archived config. The screens are `src/web/configs/` and `src/web/history/`.
