# keyloom

keyloom is a local-first configurator for QMK and ZMK keyboards, and for the MacBook's built-in keyboard, with an AI agent that proposes layout changes you can preview on the keys.

[Website](https://keyloom.planetaryescape.xyz) · [Documentation](https://keyloom.planetaryescape.xyz/docs/)

![keyloom showing a Moonlander layout in the dark theme](docs/screenshots/board-dark.png)

## What you can do

If validation refuses a proposal, choose **Plan a revised proposal** to open an editable request retaining its original goal. Opening sends nothing: choose **Send request**, preview the validated replacement, then **Apply** separately. Historical refusals may record only validation categories; keyloom says when the exact target is unknown. Unsent request edits survive Home navigation for that config, not a browser reload.

The CLI equivalent is `keyloom agent replan <config> --proposal <id> --draft --format table`, or `--conversation <id> --turn <user-message-id> --draft`. Draft mode is read-only; omit `--draft` only to start a new proposal run. See [CLI recovery](docs/blueprint/10-cli.md#recover-a-refused-proposal).

- Configure any QMK or ZMK keyboard, and the MacBook keyboard, from one app.
- Click a key and change it. Tap, hold, double-tap and tap-then-hold are slots on the key, and macros and combos are made on the board.
- Edit supported ZMK encoder turns per layer and keep their presses as ordinary keys. [Try mouse turns on Base with media on Numbers](docs/encoder-layers.md).
- Configure the Ploopy A+ trackball's six buttons, knob presses and per-layer turns. [Try volume turns without changing the presses](docs/ploopy-aplus-turns.md).
- Have changes reach the keyboard without touching it, where the board supports that.
- Tell the AI what's in your way. It proposes changes, and you preview them on the keys before accepting.
- Copy a setup from one of your boards to another, even when the keys differ.
- Keep several configs per board, with a version history you can go back to.
- Use the typing lab. It records you typing, measures each finger, and tests home-row-mod timings on the recording.
- Plug in a new keyboard and put your config on it.
- Choose activity tests in the board review that opens after an import, or during new-board copying, then see measured before/after costs on review suggestions. Tests need Docker on macOS or Linux and a QMK or ZMK config; Windows and the MacBook's Kanata config are not supported yet. Tests never flash a keyboard.
- Reviews preserve existing custom actions and distinguish source checks from firmware-test coverage. Reconnecting a keyboard, even at the same config revision, or automatically refreshing an outdated review while the active keyboard is connected starts a fresh analysis on your chosen provider; normal provider charges apply to both. Unfinished reviews withhold result controls. [Review freshness and limits](docs/blueprint/27-board-review.md).

## The main screens

Click a key and a card opens beside it. This one is a hold-tap key: F when tapped, Command when held.

![The key card open on a hold-tap key](docs/screenshots/key-card.png)

The same board in the light theme.

![The Moonlander in the light theme](docs/screenshots/board-light.png)

If the conversation is closed, press `⌘K` to open it. Describe what's wrong, or pick a suggestion.

Type `proposals` in the conversation. To see pending changes, press Enter only when the Proposals row is highlighted. [Local commands](docs/agent-views.md#open-a-panel-without-sending-a-message) run without sending a message.

You can also ask it to open History, the typing lab, Decisions or settings. These requests only open the existing view; they do not record, change settings or apply anything. See [ask the agent to open a view](docs/agent-views.md).

If a background read fails, keep the loaded editor open and use its recovery control. `Resume reply` reads accepted work without sending it again. [Recover work after a failed read](docs/recover-work.md) covers chat, model setup, install tracking and archived config cards.

![The conversation column with suggested starting points](docs/screenshots/ask-keyloom.png)

History shows what was on the keyboard and when. You can name a version, compare it with now, or go back to it.

![History with two named versions and one change not yet on the keyboard](docs/screenshots/history.png)

The typing lab starts from a short card. Typing stays on your machine.

![The typing lab start card](docs/screenshots/typing-lab.png)

When you plug in a keyboard keyloom hasn't met, it asks which one it is.

![The new-keyboard card naming a Corne](docs/screenshots/new-keyboard.png)

The Glove80 gets the same editor.

![The Glove80 board](docs/screenshots/glove80.png)

The screenshots use keyloom's test fixtures and fake keyboards; nothing in them is connected to a real keyboard.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | sh
```

The script downloads the standalone CLI for your machine from the latest GitHub release, checks it against `SHA256SUMS`, and puts it in `~/.local/bin`. Releases exist for macOS (Apple silicon and Intel) and Linux (x64). Add `--version vX.Y.Z` to pin a release.

On Apple Silicon macOS, you can install the desktop app and link its bundled CLI in one step:

```sh
curl -fsSL https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.sh | sh -s -- --desktop
```

You can also download the versioned `.dmg` (or `.app.zip`) and its `.sha256` from the [release page](https://github.com/planetaryescape/keyloom/releases), drag `keyloom.app` into Applications, and choose **Install command-line tool** from the menu bar to link `keyloom` onto your `PATH`. Verify the checksum before you install, and quit any existing app normally before you replace `keyloom.app`. [Verify the desktop installation](docs/verify-desktop-install.md) covers checksum, signature and running-version checks. When keyloom offers an update, choosing to install it restarts the app (D-481); an app replaced on disk by hand needs Quit and reopen.

Run guided first-time setup in the terminal, or open the app directly:

```sh
keyloom setup
keyloom web
```

Windows x64 (PowerShell): `irm https://raw.githubusercontent.com/planetaryescape/keyloom/main/install.ps1 -OutFile install.ps1; .\install.ps1 -AddToPath` installs a checksum-verified unsigned executable under `%LOCALAPPDATA%\Programs\keyloom`; omit `-AddToPath` to leave PATH unchanged, use `-Version vX.Y.Z` to pin a release, or set `KEYLOOM_INSTALL_DIR` / `KEYLOOM_DOWNLOAD_BASE` for another directory / mirror. Windows currently supports diagnostics, import, layout, boards and change; build, flash, sync, lab, kanata and serve are [not available yet](docs/blueprint/13-roadmap.md#rung-24f-i-can-use-the-device-helper-on-native-windows). The installed journey is checked on a native Windows runner in CI; the executable is unsigned, so keep SmartScreen and antivirus enabled.

On macOS or Linux, start the app:

```sh
keyloom web
```

This opens the web app at `http://127.0.0.1:4477`. `keyloom serve` is the same command. Use `--port` to change the port and `--no-open` to skip opening the browser. Once you have a config, the app opens on a pegboard wall that holds up to four of your most recently used keyboards. Pick one to open it in the editor; the home button in the top bar takes you back to the wall.

If the browser shows different keyboards from the desktop app, check which server you opened. A server started with `--data-dir` reads the library in that directory. The desktop app normally uses `$XDG_DATA_HOME/keyloom`, or `~/.local/share/keyloom` when the variable is unset. To compare the saved layouts with the four most recent boards, use the same directory as the server. For example, if it started with `--data-dir /tmp/other`, run the following commands. For the default library, omit `--data-dir /tmp/other` and use the same environment as the server.

```sh
keyloom --data-dir /tmp/other layout list
keyloom --data-dir /tmp/other layout recent
```

Building firmware needs Docker: Docker Desktop, OrbStack, Colima or the Linux `docker` service all work. If it isn't running, keyloom starts it itself (Docker Desktop and OrbStack here, Colima through `colima start` or `colima restart`, the service through `systemctl`; `KEYLOOM_DOCKER_AUTOSTART=0` turns that off). If you have no Docker yet, Build and flash installs it: on a Mac with Homebrew, **Install Docker** runs `brew install colima docker` and starts Colima. Elsewhere it links the install page, and `keyloom doctor` prints the command. Flashing a Moonlander needs [Zapp](https://github.com/zsa/zapp), which Build and flash also installs with Homebrew. On a Mac without Homebrew, **Get Zapp** downloads Zapp's release from GitHub, checks it against a checksum keyloom carries and keeps it in `~/Library/Application Support/keyloom/bin`; the MacBook's **Get kanata** does the same for kanata, and `keyloom doctor --download zapp` or `--download kanata` does it from the terminal. `keyloom doctor` checks both, along with the bundled device helper. `keyloom doctor --start-docker` starts the engine before it checks, and `keyloom doctor --install-docker` installs it first.

To check only the installed helper, without device discovery, credentials or Docker:

```sh
keyloom --data-dir /tmp/keyloom-doctor-scratch doctor --device-helper-only
```

This reports the paired release, protocol, target, SHA-256 and capabilities. On Apple Silicon Macs the helper is keyloom's keyboard connection: it lists `hid.list`, `hid.open`, `hid.write`, `serial.list`, `serial.open`, `serial.touch.1200` and `serial.touch.1201` (D-433). On Intel Macs, Linux and Windows it is diagnostics only (`capabilities: []`) and Intel/Linux keyboard connections use the existing TypeScript transports; Windows device operations remain unavailable. A corrupt or mismatched pair fails with an installation code, without opening a keyboard. See [build, cache and repair details](native/device-helper/README.md).

To start from your existing layout, import it:

```sh
keyloom import --board zsa/moonlander ~/Downloads/oryx-source.zip
keyloom import --board moergo/glove80 ~/Downloads/layout.keymap
```

## Supported boards

| Board | Firmware | Import from | Flashing | Per-key colours |
|---|---|---|---|---|
| ZSA Moonlander (rev A and B) | QMK | Oryx source zip | Zapp. Hands-free once a keyloom build is on the board | Yes |
| [Ploopy A+ trackball](boards/ploopy/aplus/README.md) | QMK | Factory default or QMK source folder | UF2 boot drive, entered manually. Physical acceptance after flashing remains unchecked | No per-key RGB |
| MoErgo Glove80 | ZMK | Layout Editor `.keymap` | UF2 drive per half. keyloom's `keyloom-zmk` module lets it restart each half into the bootloader itself after one manual flash | No: its lights show one effect across all keys |
| foostan Corne | ZMK | ZMK `.keymap` | The same as the Glove80 | No |
| Keebart Corne Choc Pro BT (46 positions, two encoders) | ZMK | ZMK `.keymap` | Matching UF2 per half on KEEBART; [first-flash record](docs/issues/keebart-corne-first-flash.md) | Per-key/layer adapter; [BT LED map verification pending](docs/issues/corne-per-key-rgb.md) |
| MacBook built-in keyboard (ANSI) | kanata | Karabiner `karabiner.json` (read only) | No flashing. keyloom writes a kanata config and reloads it | No: macOS controls the backlight |

Other boards are added as a folder under `boards/`, with no code. The MacBook board needs [kanata](https://github.com/jtroo/kanata) and a one-time setup; `keyloom remap --help` lists the steps.

For a keyboard that isn't in the table, `keyloom keyboard detect` reads USB and names QMK and ZMK boards from keyloom's index of both firmware trees. `keyloom keyboard add` builds a board definition from it. `keyloom keyboard put` then proposes your config on it, and applies nothing. QMK `atmel-dfu`, `stm32-dfu` and `caterina` recipes use your installed DFU tools; unsupported bootloaders remain manual. Those recipes have been tested with fake tools, not physical keyboards.

If you configured your keyboard on another computer, plug it in over USB. When keyloom recognises its build code, setup shows you how to [bring over the exact layout you built](docs/blueprint/10-cli.md#export-a-layout-and-import-it-as-a-new-config). You can also import your original file, copy another config or start a new layout. Setup leaves the keyboard unchanged.

The typing lab has [recorded a Moonlander and a Glove80](docs/research/spikes/S59.md) on an Apple Silicon Mac. Recording on Intel Macs and Linux has been tested with simulated keyboards only. The new-keyboard flow and the Keebart Corne have been used on physical boards.

### Manage your keyboards

The keyboard name in the top bar opens a searchable picker, even for a large collection. Choose **Manage keyboards…** there (or **… → Keyboards…**) to remove one from your setup, restore it, or prepare a board-only contribution.

Removal keeps every config and its history and stops automatic syncing; it does not change firmware or disable running software remapping. Restore brings it back with syncing paused. Archived-only boards are available under **Removed**, not in the picker. First-run setup works without an existing layout: connect a keyboard, choose a supported one, or search QMK/ZMK by name.

The CLI equivalents are `keyloom keyboard list`, `keyloom keyboard remove <board>`, `keyloom keyboard restore <board>`, `keyloom keyboard add-file <file>` and `keyloom keyboard contribute <board> --out <new-directory>`. Contribution export includes a handoff to `/add-keyboard` and [CONTRIBUTING.md](CONTRIBUTING.md), and never publishes anything. Collection entries currently represent board models, not independently targeted physical copies of the same model.

## AI providers

Choose a provider and model in step 3, even if you are already signed in. Choose **Skip for now** to edit by hand. To change your choice later, open **Settings → Agent for new conversations** or select the model beside Send. Each conversation keeps its provider and any recorded model. [Older chats without a model ID](docs/blueprint/19-model-providers.md#choosing-a-provider) use the current choice for that provider.

| Provider | What it needs |
|---|---|
| Anthropic | A key pasted in the app, `keyloom provider key set anthropic`, or `ANTHROPIC_API_KEY` in the environment |
| OpenRouter | A key pasted in the app, `keyloom provider key set openrouter`, or `OPENROUTER_API_KEY` in the environment |
| Codex CLI | Install `codex` and choose **Sign in with ChatGPT**, run `codex login`, or set `CODEX_API_KEY` for API billing |
| OpenAI compatible | A Chat Completions base URL, a model that supports function calls and an API key if the server requires one |

For a local server, replace `MODEL` with a model ID that supports function calls. [Check the connection and switch servers](docs/connect-a-model.md) before you share a real layout.

```sh
keyloom provider models openai --base-url http://localhost:11434/v1
keyloom provider use openai --base-url http://localhost:11434/v1 --model MODEL
```

**List models** asks for model IDs without sending a message. If the server has no list, enter the model ID. The first message tests generation. The server receives your messages and any layout information the agent requests. Changing the default leaves existing chats on their original server.

For new chats, `--provider` on `chat` or `serve` takes precedence over `KEYLOOM_PROVIDER`, then the saved choice. Without a choice, keyloom checks Anthropic, OpenRouter and Codex in that order. Choose OpenAI compatible explicitly.

**No backup** is the default. If the provider runs out of credits or hits a usage or rate limit, keyloom stops. To allow one other provider to receive the first message of a new chat or a full board review, choose it under **Backup provider**. From the CLI, add `--backup PROVIDER` to `keyloom provider use`. Omit `--backup` to clear it. Include `--model MODEL` each time to keep a custom model. A launch override disables backups.

keyloom checks pasted Anthropic and OpenRouter keys with a models read that spends no tokens. Saved keys live in the macOS Keychain or Linux Secret Service. Run `keyloom provider status --json` to see the source of each credential. The [provider guide](docs/connect-a-model.md) covers setup without a key store.

The agent only proposes. A validator checks every change set against the board and the layout, and nothing is applied until you accept it.

## The CLI

Run `keyloom live --help` to [control the running app](docs/blueprint/10-cli.md#control-a-running-keyloom-session). Use `keyloom live layouts` to list layouts or `keyloom live windows` to find an open editor. Live commands return server JSON, files or event streams. Other commands default to a table in a terminal and JSON when piped.

| Command | What it does |
|---|---|
| `keyloom setup` | Guided first-time setup for a keyboard, tools and optional model (also `keyloom init`) |
| `keyloom import` | Import a layout |
| `keyloom layout`, `boards`, `config`, `version` | List layouts and boards, read a layout's firmware settings, manage configs, and move between versions |
| `keyloom provider` | Inspect model settings, choose a default for new conversations, and save or forget a key |
| `keyloom chat` | Talk to the agent from the terminal |
| `keyloom agent show` | Inspect saved agent work without executing it again |
| `keyloom review` | Show the board review, preview a fix, and hide or restore a finding |
| `keyloom decisions` | Read and correct what keyloom remembers about your choices |
| `keyloom change` | Check, propose and apply changes |
| `keyloom undo` | Take back the last revision |
| `keyloom build`, `flash`, `sync` | Build firmware, flash it, and show where each keyboard stands |
| `keyloom remap` | Set up and manage the MacBook keyboard through kanata |
| `keyloom keyboard` | Detect, add (from the index or a local layout file) and put a config on a new keyboard |
| `keyloom lab` | Record typing, analyse it, and turn suggestions into proposed changes |
| `keyloom workload` | Test a config against deterministic typing tasks and compare supplied changes without applying them |
| `keyloom emulate` | Print what a layout would send for a sequence of key presses, using the real firmware logic |
| `keyloom doctor` | Check the database, installed device helper, Docker, Zapp and firmware checkouts |

Run `keyloom --help` for the rest. Use `--data-dir <path>` to work in a scratch directory.

`layout export <layout> --out <file.json>` and reimporting that keyloom document as a new config are released; see the [CLI reference](docs/blueprint/10-cli.md#export-a-layout-and-import-it-as-a-new-config). Agents can follow [skills/keyloom/SKILL.md](skills/keyloom/SKILL.md) for the checked-proposal loop and hardware safeguards.

## Privacy

keyloom runs on your machine. There is no account and no hosted backend. Layouts, history, conversations and typing sessions live in a local SQLite database in `$XDG_DATA_HOME/keyloom`.

Network traffic happens only in these cases:

- **List models** and `keyloom provider models` request model IDs from the selected server with its key, if supplied. They send no prompts or layout data. Codex reads its list locally.
- Chat and full board reviews send your messages, the layouts and board descriptions the agent reads, and your recorded decisions to the provider you pick. Only a [backup you choose](#ai-providers) can receive a new chat or full review after a limit.
- Typing lab recordings never go to a model. The agent sees aggregated findings and key names, never the passage, the typed text or the raw recording.
- Building firmware fetches pinned firmware sources and Docker images.
- Board geometry/default-keymap lookups can fetch pinned source files. `doctor` reads model metadata to check configured Anthropic and OpenRouter keys, without generating text.

## Learn more

- [The documentation](https://keyloom.planetaryescape.xyz/docs/) covers each task: editing, syncing, flashing, the typing lab and the CLI.
- [docs/blueprint](docs/blueprint/README.md) is the design: the architecture, the layout model, the agent, each board and firmware, and the decisions behind them.
- [Pair a ZMK keyboard with another computer](docs/pair-bluetooth.md) covers Bluetooth profiles, pairing and the Unpair key.
- [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add a keyboard. In Claude Code, the `/add-keyboard` skill in `.claude/skills/add-keyboard/SKILL.md` walks you through it.

## License

keyloom is licensed under [AGPL-3.0-or-later](LICENSE). Contributions are accepted under the same license.
