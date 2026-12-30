# 10: CLI

Source update, 2026-12-30 (D-759). `provider models` lists model IDs. `provider use` sets one optional backup, off by default.

Source update, 2026-12-30 (D-757). `keyloom keyboard read <code>` previews the left Keebart Corne boot drive. Only `--restart` asks the connected half to enter its bootloader. If the result is `waiting` or `manual`, run the command again without that flag once the drive appears. By default, the `ready` JSON preview includes the layout. Add `--save` to store the layout locally or reuse the matching unedited copy (D-760). A successful save returns `layoutId`, `revisionId` and `name` in JSON. Press the left reset button once to resume typing.

Source update, 2026-12-30. `keyboard detect` reports the build code (`build_key` in JSON) when a known keyboard reports a keyloom build over USB. On the computer that built it, [export that revision](#export-a-layout-and-import-it-as-a-new-config) with `layout export --build`.

Source update, 2026-12-20. Use `copyHold` in `keyloom change check` to preview a hold and its timing on another key. `from` and `to` are slots. `keyloom change show` names both positions and says which tap stays put (D-734).

Source update, 2026-12-20. `keyloom review show` can name the keys to hold and tap when a ZMK layer lacks a direct return key (D-733).

Source update, 2026-12-20. If keyloom finished writing the current revision but could not confirm it, `keyloom sync status` gives the command to check that write (D-731).

Source update, 2026-12-13. QMK now gets the same 100 ms before the first key in `keyloom emulate` and Typing lab. Report times still start at the first keypress (D-708).

Status: `keyloom live` controls the running server and its open windows (D-722). The existing offline commands still work without a server. For the original checks, see the [audit closeout](../research/blueprint-audit-closeout.md) and [workload evidence](../research/workload-evaluator.md).

The CLI is the canonical surface (D-030, taken from spotuify). Everything the web app can do, a `keyloom` subcommand can do, and both call the same core modules ([01](01-architecture.md)). The CLI is how coding agents check their own work while building keyloom, and how BK or an agent scripts it. A feature that exists only in the web app is incomplete.

## Control a running Keyloom session

If the desktop app is open, use its data directory. Otherwise, run `keyloom serve --no-open` in a separate terminal. Use the same `--data-dir` on both commands. A server can sync an edit to a keyboard automatically. Use a scratch directory for experiments.

```sh
keyloom live --help
keyloom live actions
keyloom live layouts
keyloom live configs --archived 1
```

`actions` lists the server commands as JSON. Read each path parameter in order as a positional argument. Pass query fields as options. For example, `configs/:config/compare?to` takes `keyloom live compare "$config" --to "$revision"`.

For commands with JSON input, use `--schema` to see the fields without sending a request. Use `--input file.json` or pipe JSON to `--input -`. Keep credentials out of shell arguments and history.

```sh
keyloom live parse-binding synchronized --schema
printf '%s\n' '{"expression":"KC_A"}' | keyloom live parse-binding synchronized --input -
```

On the synchronized Moonlander example, the result contains `{"kind":"key","code":"A"}`. Replace `synchronized` with the layout name or ID from `live layouts`. To validate edits before saving, compare `live check "$layout" --schema` and `live apply "$layout" --schema`. Send the proposed edits to `check` first. Apply only after you review the result.

Live commands return the server's JSON. A failed request writes the error to stderr and exits with a nonzero code. A lost reply leaves the outcome unknown. Check the state before you retry a write. The commands `events`, `agent-events` and `chat` stream server-sent events. Stop watching with Ctrl-C. To cancel a job, use its cancel command.

| Task | Command |
|---|---|
| Watch sync and layout changes | `keyloom live events` |
| Check a build | `keyloom live build-status "$build"` |
| Stop a build | `keyloom live build-cancel "$build"` |
| Save firmware to a new file | `keyloom live artifact "$build" --out firmware.bin` |
| Check a flash | `keyloom live flash-check "$flash"` |
| Stop waiting for a bootloader | `keyloom live flash-cancel "$flash"` |
| Check Docker | `keyloom live docker` |
| Read the restart log | `keyloom live docker-log` |
| Find the Keyloom log | `keyloom live log` |

`live import` accepts the original file with `--input` and requires `--board`. For stdin, also pass `--filename`. Use `live keyboard-contribute --input board.json --out contribution.zip` to save a board archive. Both download commands refuse to overwrite files.

### Control a specific window

Open the updated app or a page served by the updated server. Run `keyloom live windows` and set `window` to one of the returned IDs. An empty list means that no page is connected. The other server commands work without a page.

```sh
keyloom live window "$window" --schema
printf '%s\n' '{"action":"inspect"}' | keyloom live window "$window" --input -
```

Inspection returns visible text and numbered controls. It can include private layout and conversation data. Use a target from the latest inspection of that window. For example, if target 3 opens the keyboard, run the following command.

```sh
printf '%s\n' '{"action":"click","target":3}' | keyloom live window "$window" --input -
```

Inspect again to check the result. `dispatched` means the page received the event. The action can still fail or need confirmation. Each inspection replaces the previous targets. Reloading the page changes the window ID. A sleeping tab can stay listed. If a window times out, bring it to the front and inspect it again. The page discards actions that arrive after five seconds.

Use `fill` with `value`, `key` with `key` and optional `code`, or `drag` with a destination target in `to`. The other actions are `hover`, `leave`, `focus`, `blur` and `contextmenu`. Use the file commands for uploads and downloads. Browser permission prompts, operating system authorisation and physical keyboard steps still require a person.

## Command tree

Encoder turns use `setSensorBindings` through `change check`, `change propose` and `change apply`, not a separate encoder command. See [the scratch mouse/media recipe](../encoder-layers.md) for availability and a complete example.

```
keyloom
  live <command>                           control the running server or an open window; see Control a running Keyloom session
  serve [--port P] [--no-open]             start the local web app and open it in the browser (also: web; default port: config.json server.port or 4477)
                                           [--reuse | --replace] [--client-protocol N]   see Serving beside another keyloom
  setup [-y|--yes]                         guided first-time setup: keyboard, tools and optional model (also: init; D-749)
  boards list                              boards keyloom has definitions for
  boards show <board>                      physical keys, hands, firmware, build and flash recipe
  boards check <dir>                       validate a board definition (for contributors, 04)
  boards geometry <board-or-dir>           regenerate geometry.json from the pinned firmware tree
  keyboard list                            your keyboards, including removed ones you can restore
  keyboard remove|restore <board>          stop managing a keyboard, or bring it back with sync paused; never flashes
  keyboard contribute <board> --out <dir> [--as <maker/keyboard>]   package a board-only contribution; publishes nothing
  keyboard detect [--search T]             the QMK and ZMK keyboards on USB: the board keyloom has, or ranked candidates with the reasons (22)
  keyboard add-file <file> [--name N] [--home-row N] [--layout L] [--force]   derive a layout-only local board from a QMK info.json/keyboard.json or ZMK physical layout file (D-751)
  keyboard add --candidate C [--home-row N] [--layout L] [--controller B] [--force]   derive a board from the firmware tree, check it, store it in the data directory
  keyboard put <layout> --on <board> [--name N] [--placements <pairs...>] [--layers <layers...>] [--activities <ids>]   map a layout onto that board as proposals on a new config; nothing is applied or flashed

  import --board <board> <file> [--name N] [--activities <ids>]   import an existing layout; prints the new layout ID and an import report
  layout list
  layout recent                            the boards on the home wall: up to four, most recently opened (or edited) first
  layout show <layout> [--layer L] [--rev R]   grid per layer, or the IR with --format json; L is the layer's number from 1, its ID or its name (D-683)
  layout settings <layout> [--rev R]       the firmware settings the Settings page offers: value in force, default, stored or not, why forced (read only, D-459)
  layout export <layout> [--rev R] --out <file.json>
  layout export --build <code> --out <file.json>
  layout upgrade <layout>                 read recognised kept Oryx colours and tap dances into the model

  change check <layout> --ops <file|-> [--base <revision>]   validate ops against head; prints the ValidationResult (07)
  change propose <layout> --ops <file|-> --explain <text> [--reason <text>]   save an editor-style change set; --reason is remembered when it is applied
  change list <layout> [--status proposed]
  change show <cs>                         ops, explanation, trade-offs, validation, reminders
  change apply <cs>                        prints the decision it wrote, if any
  change reject <cs>
  undo <layout> [--rev R]                  undo the head; --rev asserts the expected head, not a restore target

  chat [layout] [message] [--message TEXT] [--conversation C] [--select L:12,13,14] [--provider P]
                                           one agent turn; streams the reply; prints any proposals
  conversations list <layout>
  conversations show <conversation>         stored public messages and working details
  agent show <run-or-request>               inspect saved work without executing it
  agent start <layout> <message> --request-id <id> [--conversation C] [--provider P]
  agent replan <layout> --proposal <id> [--draft] [--provider P] [--json]
  agent replan <layout> --conversation <id> --turn <user-message-id> [--draft] [--provider P] [--json]
  agent answer <run> <question-tool-id> <text> --request-id <id>
  agent cancel <run-or-request>             request Stop; committed preparation remains
  agent cancel <request-id> --request       save Stop even before the request is accepted
  provider models <provider> [--base-url URL] [--key-stdin]
  provider use openai --base-url URL --model M [--key-stdin | --forget-key] [--backup P] [--json]
  provider status [--json]                 active provider/model and credential availability; no generation
  provider use <provider> [--model M] [--backup P]   save the default and optional backup in config.json
  provider key set|forget <provider>       save a checked key from stdin in the system key store, or remove it (D-496)
  review [layout] [--run] [--force] [--provider P] [--activities prose,shortcuts|none]
                                             show saved review; selected tests need Docker; --run can call a model
  review rolls [layout] [--finding <id>] [--json]   preview a local fix for accidental home-row modifiers
  review rolls [layout] --finding <id> --apply --base <revision>   save one preview
  review fix [layout] [--provider P]         one agent run for all visible problems and hints (legacy)
  review fix [layout] --finding <id> [--draft] [--provider P]   request or print a repair for one current visible finding
  review dismiss|restore <item> [--layout L]   hide or restore a finding

  decisions list <layout> [--status S] [--kind choice|priority]
  decisions show <dec>
  decisions edit <dec> [--goal …] [--choice …] [--reason …] [--status …]
  decisions retire <dec>
  decisions outcome <dec> --status tried_helpful|tried_unhelpful --note <text>
  decisions due <layout> [--now <time>]    choices a week old that have not been asked about (Q6)
  decisions dismiss <dec>                  stop asking whether it worked out

  generate <layout> [--rev R] [--board-rev B] --out <dir>  write firmware source without building
  build <layout> [--rev R] [--board-rev B] generate and build; prints the build ID and artifact path
                                           (--board-rev reva|revb; detected from a connected keyboard when omitted)
  flash [--build B] [--layout L]           flash the newest successful build of L, or B
  emulate <layout> (--keys "<script>" | --script <file>) [--rev R] [--board-rev B]
                                           run the real firmware logic and print what the keyboard would send
  lab passages <layout>                    the passages the typing lab can ask for, built from the layout's own home row
  lab start <layout> [--passage P | --text T]  record the connected keyboard while you type a passage; Ctrl-C ends it
  lab analyse <session> [--no-propose] [--max-runs N] [--show]  replay it, say what went wrong per finger, try other settings on it
  lab sessions [layout]                    recorded sessions, newest first
  lab show <session>                       show what you typed in a session and its prompt passage (local only)
  lab delete <session>                     delete a session with its recording and what you typed
  workload list                            list built-in deterministic typing workloads
  workload evaluate <layout> [--builtin S | --suite <file>] [--rev R] [--board-rev B]
                                           test an existing config without recording or changing it
  workload compare <layout> --ops <file|-> [--builtin S | --suite <file>] [--rev R] [--board-rev B]
                                           compare a supplied patch in memory
  flash ... --volumes-root <dir>            where UF2 boot drives appear, for boards that flash to a drive
  flash ... --wait <minutes>                how long to wait for a bootloader key press (1 to 60, default 2)
  flash --reboot-only [--board B]          only restart the attached keyboard into its bootloader (keyloom firmware only)
  flash --reboot-only --board B --half H  ZMK: ask one half (left|right) to restart; the bootloader is not verified
  flash --check <flash>                    read which build the keyboard runs now, for a flash that wasn't verified; flashes nothing (D-501)
  sync run <layout> [--wait]               build the head, flash it hands-free and check the keyboard came back running it
  sync status                              each board's state, and the config on its keyboard
  config list [--board B] [--archived]     a board's configs, marking the one on the keyboard
  config new <name> --from <config> [--rev R | --from-version V] | --from import <file> --board B | --blank --board B
  config rename|archive|restore <config> [name]   archive hides a config; it refuses the one on the keyboard
  config delete <config> <name>            name typed again; refuses the one on the keyboard
  config use <config> [--wait]             make it the config on the keyboard and sync it once
  version list <config>                    versions newest first, revisions folded under each
  version name <config> <revision|version> <name>
  version restore <config> <revision|version|name>   a new revision (the go-back path); not a sync
  version compare <config> <revision|version|name>   key-by-key diff against the head
  autosync on|off|pause|resume|status <board>   whether Apply puts the change on the board by itself
  remap setup [--board B] [-y|--yes] [--no-run] [--print-command]   prepare LaunchDaemon, offer kanata/driver updates, and run administrator setup after confirmation (macOS only; names the kanata folder when --data-dir is set; D-749)
  remap doctor [--board B] [--print-command]   read-only check of kanata, driver, daemon and port
  remap apply|disable|confirm-exit-chord    MacBook kanata management (macOS only; see remap --help, 21)
  doctor [--device-helper-only]            installed helper; normally also Docker, checkouts, keyboards, API key and database
  doctor --start-docker                    the same, starting Docker Desktop, Colima or the service first when it isn't running
  doctor --install-docker                  the same, installing Docker first (Colima, with Homebrew on a Mac) and starting it, only where there is no Docker (D-500)
  doctor --download kanata|zapp            on a Mac without Homebrew: download the pinned release and check its SHA-256 first
  doctor --restart-docker                  the same, quitting and reopening the Mac app that refuses this account Docker's socket; a working Docker is left alone (D-499)
```

`<board>` is a board ID, such as `zsa/moonlander` or `moergo/glove80`. `<layout>` takes the `lay_` ID or the layout's name, provided the name is unique.

`layout history` and `layout delete` were planned names, not implemented aliases. Use `version list <config>` for history and `config delete <config> <name>` for guarded deletion. `boards check --offline` checks local files without fetching the pinned geometry.

### Stop a quick pair of letters from turning into a shortcut

```sh
keyloom review rolls Travel --format table
keyloom review rolls Travel --json
```

Replace `Travel` with your config name or ID. The table lists the affected keys, how long to wait for a one-handed shortcut and the command to save that preview. Check the scope first. QMK's setting covers tap-holds on **every layer**. A fix for a ZMK or Kanata config lists just the affected letters.

```sh
keyloom review rolls Travel --finding <finding-id> --apply --base <base-revision-id>
```

Use the command from the table. It includes the absolute path to your data directory if you passed `--data-dir`. Without `--apply`, this command only previews. Saving needs both `--base` and `--finding`, even for a single hint. Another window can hide a hint without changing the revision. A missing hint ID or base exits with code 2. A changed base exits with code 5. Preview again if the config changed or the hint was hidden. One Undo restores the previous config. Your usual sync settings still apply.

The preview JSON includes `layout_id`, `base_revision_id` and `previews`. Each entry has `finding_id`, `summary`, `scope` (`letters` or `layout`), `tradeoff`, `keys`, `ops` and `validation`. An empty list means no visible hint qualifies. The save result includes `layout_id`, `revision_id`, `change_set_id` and `validation`. Use `--format ids` for finding IDs in a preview or the new revision ID after saving.

### Request a repair for one review finding

```sh
keyloom --data-dir <scratch> review fix <layout> --finding <finding-id> --draft
keyloom --data-dir <scratch> review fix <layout> --finding <finding-id>
```

`--draft` prints the shared human-readable request without starting a model run or writing a proposal, conversation or layout revision. Without `--draft`, the command explicitly starts a proposal run for that visible, current problem or hint. Hidden, missing, stale and non-fixable findings are rejected. Use `--format json` (or `--json`) to receive `schema_version`, `layout_id`, `head_revision_id`, `finding_id` and `request`. Omitting `--finding` preserves the legacy broad `review fix` behavior.

## Read a layout's firmware settings

```sh
keyloom --data-dir <scratch> layout settings <layout> [--rev <revision>]
```

One row per option the Settings page offers for the layout's board: `key`, plain `name`, the `value` the firmware gets (a forced value included; null, shown as `expression`, when the layout stores text such as `(TAPPING_TERM + 10)`, with the text in `source_text`), the `default` with no setting from keyloom, whether the layout `stores` it, and `forced_by` when something forces it, such as a Caps Word key turning on `CAPS_WORD_ENABLE`. `--format json` carries `layout_id`, `name`, `board_id`, `revision_id` and `settings`; jsonl prints one option per line; ids prints the keys. The command only reads. To change a value, send a `setFirmwareSetting` op through `change check` and `change propose` ([D-459](14-decision-log.md)).

## Export a layout and import it as a new config

To get the exact saved revision from another computer, run `keyloom keyboard detect` on the computer with the keyboard attached. On the original computer, replace `123456ABCDEF` with the code it showed.

```sh
keyloom layout export --build 123456ABCDEF --out my-layout.json
```

The code must match exactly one stored build and that build must have succeeded. The export uses the revision recorded for that build, even after later edits. Omit the layout name and `--rev` when using `--build`. Copy the file to the other computer and choose **Import a layout**, or import it with `config new`.

To choose a layout by name or ID instead, run the following in a scratch directory.

```sh
keyloom --data-dir <scratch> layout export <layout> --out <unused-file.json>
keyloom --data-dir <scratch> config new <new-name> --from import <unused-file.json> --board <same-board>
```

Export writes a JSON envelope with `kind: "keyloom-layout"`, `schema_version: 1`, `board_id`, `layout_name`, `revision_id` and the complete `layout` IR. `--rev` chooses a stored revision; otherwise it reads the head. The parent folder must exist. Writing uses a temporary sibling and rename, replacing an existing target file only after the new document is complete, so choose a new filename when keeping an older export.

`import --board <same-board> <file.json>` also reads this format. Unknown format versions, malformed documents and board mismatches refuse. Reimport starts a new config/history: the informational revision ID does not import conversations, decisions, old revisions or build artifacts. This is a keyloom document, not a QMK/VIA or vendor-editor export.

## Inspect saved agent work before continuing it

```sh
keyloom --data-dir <scratch> --format json agent show <run-or-request-id>
keyloom --data-dir <scratch> conversations show <conversation-id>
```

These reads do not launch a model or repeat a tool. The run snapshot includes its status, sequence, cancellation request and committed preparation references. An interrupted run is not automatically retried.

Use a fresh request identity for intentional new work. `start` and `answer` wait for work owned by that CLI process; repeating the same identity with exactly the same scope/input returns its original run instead of executing again. Changed input with an existing identity refuses. A configured model provider is required to start new work.

```sh
keyloom --data-dir <scratch> agent start <config> 'Explain this layout' --request-id <unique-request-id>
keyloom --data-dir <scratch> agent answer <run> <question-tool-id> Left --request-id <unique-answer-id>
```

A run that stops on a question prints the question, its options and the `keyloom agent answer …` line in table format, whether it is a copy's target or the run the command started; then the turn is BK's to answer.

Stop is explicit and does not roll back saved configs, proposals or memory. `agent cancel <run-or-request>` requests cancellation of accepted work; `--request` can also persist cancellation before acceptance. Its `pending_acceptance` result is an intent, not an invented run. A live foreign owner observes the request; only its recorded terminal result confirms it stopped. The [26b contract](../research/spikes/26b-contract.md) specifies the wire shapes and fail-closed pending-Stop limit. Legacy `chat` retains stream-owned execution for ordinary conversations; copies use the bounded handoff coordinator (D-460).

## The typing lab records your typing and tunes the board to it

When a saved session has an interruption warning, `keyloom lab sessions` shows `incomplete` and `warnings` in JSON/JSONL and marks the table row `incomplete`; analysis refuses the partial trace before replay or proposals. The native-helper candidate verified this interruption path for QMK. ZMK capture gives the same guarantee on the legacy serial transport (D-429); the Rust serial backend and physical S59 serial evidence remain 24d work.

`keyloom lab start g80` prints what it records (which key, when, and what you type in this terminal), that it stays on this Mac, and how to delete it, then shows the passage and your typed text until Ctrl-C. It needs a keyboard running a keyloom build (the Moonlander over raw HID, the ZMK boards over the module's serial port), and says what to do when there is none. In JSON and JSONL formats the notice is printed on stdout with the passage, before capture starts, so stderr holds only an error document and the result is the one JSON document at the end of stdout. Table mode keeps the notice on stderr. `keyloom lab analyse typ_…` replays the recording through the layout's firmware logic in Docker, prints what went wrong per finger, and stores each setting change that clearly helps as a proposed change set with the counts from the recording; `--no-propose` prints them without storing. JSON has the counts, findings, per-finger rows and each suggestion's evidence and ops, never the passage or the typed text. [24](24-typing-lab.md) has the design.

## Test a config against a workload

```sh
keyloom workload list
keyloom --data-dir <scratch> workload evaluate <layout> --builtin prose
keyloom --data-dir <scratch> workload evaluate <layout> --builtin typescript
keyloom --data-dir <scratch> workload compare <layout> --suite tasks.json --ops patch.json
```

Workload evaluation tests named activities against the config you already have. It does not record your typing, call an AI, save a revision, start sync or access a keyboard. The existing real-core QMK/ZMK emulators need Docker and pinned firmware sources; first use can fetch those sources and images. Kanata production replay is not supported. Windows can list suites; evaluation and comparison refuse with a platform-unavailable error before layout lookup or replay.

`--builtin` accepts `prose` (the default), `typescript`, `python`, `json`, `shell` or `shortcuts`. These are tiny original test samples, not measured activity frequencies. `--suite` instead reads a strict version-1 JSON file; passing both flags refuses. `--rev` selects a stored revision, and `--board-rev` selects a board revision without detecting a connected device. The default board revision is the first declared. Comparison reads a ChangeOp array or `{ "ops": [...] }`, with `--ops -` reading stdin as for `change check`.

Example `tasks.json`:

```json
{
  "schemaVersion": 1,
  "id": "letters-and-symbols",
  "host": "us-ansi",
  "tasks": [
    { "id": "letters", "kind": "text", "text": "see" },
    { "id": "braces", "kind": "text", "text": "{}" },
    { "id": "copy", "kind": "hid", "strokes": [{ "key": "C", "mods": ["LCTL"] }] }
  ]
}
```

Task IDs are unique lowercase slugs. Text preserves case, whitespace and order; characters outside the US literal mapping are unsupported, not normalized or omitted. A `hid` stroke names a canonical keyboard key and the exact modifier sides required at keydown; receiving Control-C does not establish that an application performed Copy. Each task starts in a fresh firmware process with the declared host state, Caps Lock off and no repeat, compose, editor completion or application effects.

The planner searches direct keys, short taps of modeled hold-tap key sides, explicit modifier controls, and one base-accessed momentary layer with transparent fallback. It keeps shared controls down across adjacent outputs where useful. Search uses fixed budgets and stable tie-breaking, not a claim of globally optimal or habitual execution. The timing policy uses 10 ms between physical events and a 1000 ms firmware lead; a different human timing can produce a different result.

For a route the planner cannot discover, add `witness` to that task: an ordered array of `{ "at": 0, "position": 0, "action": "press" }` / `release` events. Times are milliseconds and positions are **zero-based**, unlike the one-based `emulate --keys` script. Every pressed position must be released, and no position can be pressed twice while held. A supplied witness must still pass firmware-output verification. Its physical costs are counted, but `layerEntries` and `modifierEntries` are null rather than inferred from opaque behavior.

Input limits are 65,536 bytes per suite file, 32 tasks, 512 text UTF-16 code units or HID strokes per task, 4096 requested outputs per suite, and 4096 witness events / 120 seconds per task. Invalid schema, duplicate IDs, bad witness events and invalid revisions refuse before replay. Existing pinned slots/functions are hard constraints for workload comparison, even though ordinary change validation keeps pins as warnings.

JSON evaluation carries `schema_version`, `schemaVersion`, `identity`, `suite`, `policy`, `coverage`, `tasks`, `structuralWarnings` and `assumptions`. Identity includes hashes of layout, board, suite, policy, generated source and build recipe, plus configured firmware and evaluator versions; it is not a measured running-container digest. Each task retains its physical trace, received reports, expected/actual keydowns, warnings, search bounds, costs and `costsVerified`. Costs include keydowns/releases, peak simultaneous physical keys, control entries, per-hand/finger activations and transition counts. Finger attribution comes from board metadata, not measured motion.

| Task status | Meaning |
|---|---|
| `verified` | Exact sequential HID output matched and final HID was released; costs describe that witness |
| `unsupported` | Goal, backend or required route semantics are not supported |
| `no-route-within-supported-subset` | No route was found in the narrow grammar; not a proof of unreachability |
| `search-limit` | The planning/event budget prevented a complete route |
| `output-mismatch` | The chosen witness produced wrong, extra, partial or held output |
| `warning-tainted` | Output matched, but an unrecognized emulator warning prevents a verified claim |
| `execution-error` | Firmware build or replay failed; inspect stderr diagnostics |

Coverage retains all tasks and requested outputs, including unsupported and failed ones. The two exact QMK scan/hardware-output fidelity disclosures are retained without tainting matching; other warnings prevent verification. No result proves hidden firmware neutrality, hardware fidelity, speed or comfort.

Comparison adds `patchHash`, `validation`, `baseline`, `candidate`, `comparison`, `saved: false` and `applied: false`. Its verdict is `verified-improvement`, `equivalent`, `regression`, `tradeoff` or `inconclusive`, using keydown count and peak simultaneous keys as the two explicitly minimized objectives, protecting every task. `allTasksProtected` describes that policy; `allTasksAssessed` reports whether every task has comparable verified evidence. Any incomplete task makes the verdict inconclusive. Per-task deltas also expose release and control-entry costs; there is no whole-layout ergonomic score.

`--format jsonl` writes one complete evaluation/comparison object, not one line per task. `--format ids` is supported by `workload list` only. Build/replay errors retain the result document on stdout, put diagnostics on stderr and exit 7; invalid input exits 2, rejected patches/pins exit 4, and unsupported Windows execution exits 6. Cancellation stops remaining tasks and candidate replay, exits 7 and prints no complete result document. Other assessment statuses exit 0 because the assessment completed: inspect coverage/status rather than treating process success as proof of a usable config. Reports are printed, not saved as approvals. Replay-result caching is disabled, while existing local build artifacts and diagnostic logs can remain.

The [design and limitations](24-typing-lab.md#workload-tests-do-not-record-the-user) explain the boundary between this test and the recorded typing lab.

## Emulate prints what a layout types for a sequence of key presses

`keyloom emulate g80 --keys "hold 39 300 then tap 30"` runs the layout's firmware on this machine and prints the HID reports the keyboard would send, with the time of each in ms from the first key, then the text a US text field would show, then warnings for hardware behaviours the emulator replaced. Both [QMK](05-firmware-qmk.md#emulate-runs-the-generated-keymap-on-qmks-own-core) and [ZMK](06-firmware-zmk.md#emulate-runs-zmk-itself-on-the-host-with-a-mock-keyboard) emulation are built. They need Docker, like `build`, and no keyboard. The CLI does not offer kanata emulation (exit 2); the separate kanata simulator is used by tests.

```
   281 ms  LSFT
   300 ms  LSFT + U
   340 ms  LSFT
   360 ms  (nothing down)
text: "U"
```

`--format json` prints `{ layout_id, revision_id, firmware, reports, text, warnings, log_path }`; each report is `{ at, kind: "keyboard", mods, keys }` or `{ at, kind: "consumer", usages }`, with keyloom's own key names (`A`, `BACKSPACE`, `AUDIO_VOL_UP`) and modifier names (`LCTL LSFT LALT LGUI RCTL RSFT RALT RGUI`). `jsonl` prints one report per line. A failed emulation exits 7, like a build.

The key script (`src/firmware/emulate/script.ts`) numbers keys as the editor does (position + 1). Steps are separated by `then`, `;` or new lines, and `#` starts a comment in a `--script` file:

| Step | Meaning |
|---|---|
| `tap 31` | press key 31 and let go 40 ms later; the next step starts 20 ms after that |
| `tap 31+32` | press both together and let go together, for a chord or combo |
| `hold 31 [ms]` | press key 31 and keep it down; the next step starts `ms` later (default 400) |
| `release 31` | let go of a held key; keys still down at the end are released, last pressed first |
| `wait 200` | let 200 ms pass |
| `@500 tap 31` | start the step at 500 ms instead of right after the previous one |

`hold 31 300 then tap 32` holds key 31 for 300 ms, taps key 32 while 31 is down, then lets go of 31. The same text is in `keyloom emulate --help`.

## sync and autosync put the head on the keyboard

`keyloom sync <layout>` runs one sync in the foreground: it builds the head revision (or flashes the build it already has for it), restarts the keyboard into its bootloader itself, writes it, and waits until the keyboard comes back running that build. Progress goes to stderr; the result goes to stdout.

- It never replaces firmware keyloom didn't build (exit 2, naming `keyloom build` and `keyloom flash --layout`), and it needs the keyboard attached (exit 2).
- A failed build is exit 7. A failed flash, a flash that can't be verified, a flash that needed a key pressed and didn't get one, and a keyboard unplugged midway are exit 8. A keyboard already running the head is exit 0 with `status: "in_sync"`.
- Another sync running (the server's) is exit 2. `--wait` waits for it to end first.
- `--format json` prints `{ status: "synced"|"in_sync", board_id, layout_id, revision_id, sync_id, build_id, flash_id, timings_s: { wait, build, flash, apply_to_verified } }`. The times are in seconds, from the Apply that made the head.

`keyloom sync status` prints a row per board that has a layout: `{ board_id, board_name, layout_id, layout_name, config_id, config_name (the config on the keyboard), other_configs, head_revision_id, state, needs_mac, step, changes, why, error, instruction, reason, detail, auto_sync: { on, choice, paused, proven, proven_at }, last_sync }`. `state` is `in_sync`, `syncing`, `behind`, `needs_hand`, `not_connected` or `not_keyloom`. `needs_mac` is true for the MacBook keyboard when keyloom isn't running on a Mac. The table says the web's words for the MacBook: "needs a Mac" first, then kanata's states, such as "kanata isn't running" (D-685). It reads physical keyboards over USB and the MacBook through kanata, so it reports the keyboards as they are now. It exits 0 whatever it finds.

When a board has sync history, `last_sync` includes `build_id`, `flash_id` and `error_code`. For a completed write of the current revision with `error_code` of `not_confirmed`, run `keyloom flash --check <flash_id>`. This reads the keyboard without rewriting it. The previous sync keeps its original outcome.

`keyloom autosync on|off|pause|resume|status <board>` prints `{ board_id, auto_sync: "on"|"off", choice, paused, proven, proven_at }`. `on` before a flash keyloom did by itself was verified is exit 2, with how to get one. The choice lives in the database, so a running `keyloom serve` sees it at its next look.

## review shows what keyloom found in a config

`keyloom review [layout]` shows local checks of the saved layout if the full review is missing or out of date (D-726). A blank import waits for a layout to copy. When a current review exists, the command prints its problems, suggestions, hints, what the last revision fixed, what was checked and how the agent's part went. `--run` makes the head's review now and waits for the agent (it needs a model provider; the checks run without one), `--force` runs the agent again on a revision it already looked at, `--provider` picks the model as for `chat`. JSON can include `local` with `revision_id`, `summary` and `items` alongside `{ layout_id, head_revision_id, stale, review }`, where `review` is null before any, and otherwise `{ id, layout_id, revision_id, trigger, checked_at, checks, ai: { status, reason, model }, items: [{ id, source, kind, severity, code, title, body, keys, layers, proposal_id, fixes, dismissed_at }], fixed }`; `title` and `body` keep the `{key:…}` and `{layer:…}` markers. `--format ids` prints the item ids. [27](27-board-review.md) has the design.

`review --run --activities prose,shortcuts` remembers explicit workload activities and independently tests the review's suggestions (D-473). Choices are `prose`, `typescript`, `python`, `json`, `shell`, `shortcuts`; no activities are assumed. `--activities` requires `--run`, implies a fresh look at this revision, and `none` turns tests off. A config with activities also runs them on later automatic reviews. Baseline tests need Docker but not a model; suggestions still need one. Invalid/duplicate IDs exit 2. Execution availability and coverage are review evidence, not a process-success proof of improvement: inspect `review.workload.status`, each task and each comparison's verdict.

CLI JSON adds optional `workload_activities` at the root and `workload` in the review. The latter contains `activities`, `status`, `reason`, `identity`, `baseline` and `comparisons`; task fields use camelCase to match the standalone workload report. Tables show baseline counts, per-proposal verdicts and candidate-minus-baseline deltas. Unknown costs stay null in JSON. See [the activity-test contract](27-board-review.md#test-suggestions-against-your-activities). Both `import --activities …` and `keyboard put … --activities …` remember the choice before automatic review without running tests inside those creation commands. No test applies or flashes anything.

`review fix [layout]` without `--finding` retains the legacy broad request and follows it like `agent start`: a run that stops on a question prints the question and the `keyloom agent answer …` line. The GUI no longer offers a blanket Fix issues action; use **Plan a repair** on one current finding instead. `--finding <id>` requests a proposal for that current visible problem or hint, while `--draft` prints the shared request without a model call or writes. Both run forms read the review through the agent's `get_review` tool; neither applies a proposal. `--json` prints the run snapshot (or the draft object); `--provider` picks the model as for `chat`.

`review dismiss <item> --layout <config>` hides a finding; `review restore` shows it again. Neither runs a model. `--layout` may be omitted only when there is one saved config. `review show` is the explicit form of the default read, and `--json` forces JSON output.

## Check the default for new conversations

`provider status --json` reports `active`, `backup`, `locked_by`, `providers`, `key_store` and the schema version. An active provider can still need setup. `provider models <provider>` lists model IDs without changing settings. For a one-time key, use `provider models openai --base-url URL --key-stdin`. `provider use <provider> [--model M] [--backup P]` saves the choice. Omitting `--backup` removes any backup. A flag or `KEYLOOM_PROVIDER` overrides the saved choice and disables the backup. Existing conversations keep their provider and any recorded model. [Older chats without a model ID](19-model-providers.md#choosing-a-provider) can use a new default. See [Connect a model](../connect-a-model.md) for the compatible server options.

## config and version keep several layouts per board and go back to old ones

A config is a layout. Each board has one config on its keyboard (D-300); `keyloom sync <config>` refuses any other and names `keyloom config use`. All JSON carries `schema_version`.

- `config list` prints `{ configs: [{ id, name, board_id, board_name, head_revision_id, created_at, updated_at, on_keyboard, archived_at, copied_from: { layout_id, layout_name, revision_id } | null }] }`. `config new|rename|archive|restore` print `{ config }`; `delete` prints `{ deleted: { id, name } }`. A taken name, a missing source and the refusals above are exit 2 or 3.
- `config use` prints what `sync` prints, and has `sync`'s exit codes. The keyboard must be attached and running keyloom firmware, or it is exit 2 and the choice is unchanged. `config new` takes `--from-version`, not `--version`, which is the program's own flag. `--blank` starts from the board's firmware default keymap where keyloom can read one, else the empty Base layer, and `config new` prints the note saying which and why (JSON: `note`). `--from import <file> --board B` reads a file with the importers `keyloom import` runs (D-370, D-371).
- `version list` prints `{ layout_id, head_revision_id, pending: [revision], versions: [{ id, revision_id, name, put_on_at, ended_at, current, summary, created_at, revisions: [revision] }] }`. `pending` is revisions newer than the newest version. A version with `put_on_at: null` was named without being put on a keyboard.
- `version compare` prints `{ layout_id, from, to, same, keys: [{ layer_id, layer_name, position, before, after, before_label, after_label }], layers_added, layers_removed, layers_renamed, layers_reordered, lighting, macros, tap_dances, combos, hold_tap_profiles, settings, passthrough }`. `before` is the revision's binding and `after` the head's.
- `version restore` prints `{ revision_id, restored_revision_id }` (exit 4 for a rule it would break, exit 2 for no change). It creates a new head revision; there is no CLI `undo --to` flag. A running server may auto-sync the restored head, so restore is not a hardware-safe read on real data.

## doctor checks the installed helper without opening a keyboard

```sh
keyloom --data-dir /tmp/keyloom-doctor-scratch doctor --device-helper-only
keyloom --data-dir /tmp/keyloom-doctor-scratch doctor --device-helper-only --format table
```

The flag skips database, provider, Docker, USB/serial discovery and remapper probes. Without it, doctor keeps those checks and adds the helper row. A successful helper check verifies the embedded manifest/hash, exact release/protocol/target handshake, ping, shutdown acknowledgement and observed child exit. It does not check device permissions or enumerate keyboards.

JSON retains `{ schema_version, ok, checks }`. The `device helper` row adds `deviceHelper: { available, hostVersion, protocol, target, capabilities, helperVersion?, helperSha256?, code? }`. On Apple Silicon the paired helper advertises `hid.list`, `hid.open`, `hid.write`, `serial.list`, `serial.open`, `serial.touch.1200` and `serial.touch.1201` (D-433). On Intel Macs, Linux and Windows it advertises `capabilities: []`. A source/dev invocation has no helper asset: it reports `not_bundled` as a warning, without starting a process.

An invalid installed pair sets `ok: false` and exits 1, matching doctor's existing failed-check convention. Stable helper codes are `version_mismatch`, `integrity_error`, `unsafe_cache`, `protocol_error`, `timeout`, `helper_exited` and `helper_unavailable`. The helper exchange has a two-second deadline; cleanup has separate bounded waits and terminates a stalled child. Error output contains no helper payload or stderr text.

Inspect the selected cache before repairing it:

```sh
keyloom --version
ls -ld "${XDG_CACHE_HOME:-$HOME/.cache}/keyloom/device-helper"
```

Use a user-owned, nonsymlink cache that other users cannot write. Reinstall the matching keyloom release for a wrong/missing pair. If that release's extracted cache was changed, remove only its named release directory and retry; keyloom re-extracts its embedded bytes, never downloads or searches for another helper. Import/editing remains available after a helper failure. See [build and packaging reference](../../native/device-helper/README.md).

## Global flags

- `--format table|json|jsonl|ids`. The default is `table` on a TTY, and `json` otherwise. JSON output carries `schema_version`, so agents can depend on its shape. `ids` prints one ID per line for piping.
- `--data-dir <path>` overrides `$XDG_DATA_HOME/keyloom`. Tests and agents use a scratch directory so they never touch BK's real layouts.
- `--quiet`, `--verbose`.

## Output contract

- Every command that creates something prints its ID first, in table mode and in JSON.
- `layout show` in table mode prints each layer as a grid placed by the board's physical rows, the same rendering the agent gets from `get_layout` ([03](03-agent.md#tools)). A one-shot modifier prints as `OS` and its modifier, such as `OS⌘`. What the agent sees and what a human debugging it sees are the same text.
- `chat` streams assistant text to stdout as it arrives. With `--format json` it prints one final object: `{ conversationId, messageIds, proposals: [{ changeSetId, title, validation }] }`.
- A reply may name a config, a proposal, a layer or a key with a typed marker (D-468). `chat` writes the name in table mode and keeps the marker itself in `text` under `--format json`, exactly as stored; see [What a reply names](#what-a-reply-names).

## Serving beside another keyloom

One server serves a data directory (D-323). `serve --reuse` attaches to a live one and exits 0 (the desktop app uses it). `serve --replace` stops it with SIGTERM, waits for its process to exit (it finishes a keyboard write first; it is never killed; the lock wait and this wait share two minutes), and serves from this keyloom; it is refused when the live server is newer, and `--reuse` and `--replace` are exclusive. `serve --client-protocol N` is the desktop app saying which protocol it was built for (`DESKTOP_PROTOCOL`, 1): a keyloom that speaks another refuses to start, and `--reuse` with it refuses a live server whose `serve.json` `protocol` differs, or is missing, by printing `keyloom cannot attach: …` (and `keyloom can replace it: …` when the server is older or unknown) and exiting 10. Without `--client-protocol`, `--reuse` attaches to any live server. With both `--client-protocol` and `--exit-on-stdin-close`, the page and the menu bar can restart the server through `POST /api/restart`: it stops the way Ctrl-C does and exits 11, and the desktop app starts it again (D-521). Without both, that route answers 409 `restart_unsupervised`. Every `serve` first takes a lock in the data directory (`serve.lock`) until its server has announced itself, so concurrent starts take turns. `serve.json` records `version` and `protocol`.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | Unexpected error (a bug). The message includes the log path |
| 2 | Usage error: bad flags or arguments |
| 3 | Not found: layout, revision, change set, decision, build or board |
| 4 | Validation failed: `change check` or `change apply` found errors. The JSON body has them |
| 5 | Stale base: the head moved since the change set was proposed |
| 6 | Toolchain unavailable: Docker isn't running and keyloom couldn't start it, or a pinned checkout is missing |
| 7 | Build failed |
| 8 | Flash failed or timed out waiting for the bootloader |
| 9 | Model API error: auth, rate limit or refusal after fallback |
| 10 | Incompatible keyloom: the data directory's database was migrated by a newer keyloom (`schema_too_new`), `serve --client-protocol` names a protocol this keyloom doesn't speak (`client_protocol_mismatch`), or the server already running can't be used (`server_incompatible`) (D-454, D-455) |
| 11 | `serve` stopped because the page or the menu bar asked it to restart; the desktop app starts it again. Kept when the keyboard helper cleanup then fails, which still prints `cleanup_unconfirmed` (D-521) |

## Agent skill

The repo ships `skills/keyloom/SKILL.md`, so coding agents and BK's own agents can drive keyloom through the CLI. It covers the loop, which is to `import`, `layout show`, `change check`, `change propose` and `change apply`. It also covers the `--data-dir` rule for tests, and the rule that `flash` is never run without BK asking, because it rewrites the keyboard he types on. There's no MCP server, which follows BK's standing preference for a CLI plus a skill.

## Recently opened keyboards (`layout recent`)

```sh
keyloom --data-dir <scratch> layout recent
```

Prints the keyboards on the pegboard home wall (D-478): one config per board, at most four, most recently opened first, with the time each was last opened. A config that has never been opened in the editor counts from its last edit, so a data directory from before the wall still fills it. Archived configs are left out.

## View requests from the terminal (D-469)

```sh
keyloom --data-dir <scratch> chat <config> --message 'Open History'
keyloom --data-dir <scratch> agent start <config> 'Open settings' --request-id <unique-id>
```

These commands call your configured model but do not control an unrelated browser. `agent start` requires `--request-id`; repeat an ID only with identical input. If the model calls `open_view`, it immediately receives `{"version":1,"status":"unavailable","reason":"unsupported"}` before answering. No pending intent or acknowledgement wait is created. The ordinary saved presentation records the operation as declined; inspect it with `keyloom --data-dir <scratch> conversations show <conversation>` or `keyloom --data-dir <scratch> agent show <run>`. CLI commands never advertise browser ownership. Other tools in that turn retain their existing behavior. To open a view through the initiating browser instead, follow [the app guide](../agent-views.md).

## Continue a copied setup on its target

```sh
keyloom --data-dir <scratch> agent start <config> 'Put my source setup on this board' --request-id <copy-request>
keyloom --data-dir <scratch> agent show <target-run> --format json
keyloom --data-dir <scratch> conversations show <target-conversation> --format json
keyloom --data-dir <scratch> agent answer <target-run> <question-tool-id> 'Use the inner thumb' --request-id <answer-request>
```

A successful copy returns the original source run with `handoff: { layoutId, conversationId, runId, requestId }` identifying its separate target. The command waits for the target's owned work before exiting. Table output names the target question and answer command; JSON stays one source snapshot. Repeating the original request ID returns those same artifacts.

Legacy one-shot `chat` follows the handoff and returns the target outcome, including `question` when waiting and the original `configs_made`. `copy_source` reports the source turn's model, usage and any reported cost separately from the target outcome, so the two turns are not added twice. Interactive chat continues on that target layout and conversation. Ordinary legacy chats retain stream ownership; only a copy enters the durable handoff coordinator. Applying the target proposal and selecting its config for the keyboard remain separate actions.

## The copy report

`chat` on a copy and `keyboard put` print the report the app's card shows, from the same artifact (D-467). `chat` adds one line the card leaves out, because a terminal has no navigation (the card sits in that conversation already):

```
Moonlander -> Corne
156 keys came across on 6 layers, 15 of them nearest-place guesses
  Layer 0: 42 carried, 6 guessed, 30 left off
  Layer 1: 33 carried, 27 left off
  ...
112 keys did not come across:
  F1 (left pinky, function row, outer) (Layer 0): the new board has no key in this place
  ...
  and 104 more
8 combos copied
4 layer keys had nowhere of their own and were placed on free keys
2 layer keys could not be placed. Their layers need a direct return key on this board.
left out:
  LED colours were not carried: ...
  5 firmware settings on Moonlander daily (timings, features) were not carried; set them for this board once it works
  firmware code keyloom does not model (passthrough) was not carried
adapting it continues in the new config's own conversation
```

`chat` prints it once, after the copy's own reply, and `--format json` adds it as `transfer_report`. `keyboard put` prints it for the plan it made instead of the old `N keys did not come across (reasons)` line, with the per-key lines bounded to the first eight drops and "and N more"; it has no conversation, so the last line is left out. The JSON for `keyboard put` is unchanged and still carries the plan itself (`layers`, `not_carried`, `combos`, `notes`).

## What a reply names

A reply names a config, a proposal, a layer or a key with a typed marker instead of the name: `{config:<config id>}`, `{proposal:<change set id>}`, `{layer:<layer id>}`, `{key:<layer id>:<position>}` (D-468). The marker carries an id, so the client draws the name; the stored message keeps it, and an older keyloom shows the marker text, which is why it stays short.

In table mode `chat` writes the name on the stream, while the reply arrives: a marker can be split across two deltas, so an open `{` holds the text back until it closes, and a backtick that may still open a code span holds the same way (at most 64 characters each; a brace or backtick that never closes is printed as it came, a lone backtick being just a character). What it writes is a layer's name, what the key prints, a config's name, a proposal's title; a marker whose id names nothing keyloom still holds keeps the id as words, and one inside backticks stays as typed — in the stream and in the route lines alike, because a code span is code everywhere a reply is read. After the reply, one line per reference that has a command, and nothing for a layer or a key, because the board is their surface:

```
Saved it on Glove80 copy, the Layer 2 layer, and the ⌫ key. The change is on the board.
to open it: keyloom config use lay_01M65JGHPMH04G6XWDXBKF9QR3
to review it: keyloom change show cs_01M65JJX62REZ96VCR35FPNRD2
```

`--format json` is unchanged: `text` is the reply the model wrote, markers included, because a machine reader can resolve them itself and the stored message is the same text. The web draws a link on each marker that names something live ([28](28-agent-experience.md#results-use-app-owned-views-instead-of-prose-imitations)).
## Recover a refused proposal

Print and inspect a recovery request before starting new work:

```sh
keyloom --data-dir <scratch> agent replan <config> --proposal <proposal-id> --draft --format table
keyloom --data-dir <scratch> agent replan <config> --conversation <conversation-id> --turn <user-message-id> --draft --json
```

Choose either a currently invalid/conflicting proposed change or a recorded unsaved validator-refused turn. Mixed selectors, missing sources, foreign configs and still-valid proposals are rejected before model work. `--draft` writes no revisions, proposals, conversations or runs. JSON includes `version: 1`, `layoutId`, `headRevisionId`, labelled `context` and `request`, beside the normal `schema_version` envelope.

When the source turn answers a question, the draft includes its original request and the source-relevant refining questions and answers, labelled as answers rather than standalone typed requests. Saved revised proposals retain that same lineage; a later unrelated message is not used as the original goal.

Omit `--draft` to explicitly request a new proposal run; `--provider` selects its provider. This never applies a change. If wrapping the original request exceeds 8000 characters, print the draft, edit it shorter and use `agent start <config> <edited-request> --request-id <unique-id>`. The original source is never truncated or changed.
