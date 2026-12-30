---
title: What keyloom stores and sends
description: Where your layouts and recordings live, and every reason keyloom uses the network.
sidebar:
  label: Privacy
---

keyloom runs on your computer. There is no account and no keyloom server.

## What it stores

Layouts, history, conversations and typing recordings are in a SQLite database in `~/.local/share/keyloom`, or in `$XDG_DATA_HOME/keyloom` if you set that. Builds and logs are beside it.

API keys go in the macOS Keychain or the Linux Secret Service.

To keep a test away from your real library, give it another folder:

```sh
keyloom --data-dir ~/keyloom-test layout list
```

## When it uses the network

| When | What happens |
|---|---|
| You use [Ask](/docs/guides/ask/), or a full review runs | Your provider receives your messages, the layouts and board descriptions it reads, and the decisions you recorded. If it reaches a limit, only a [backup you choose](/docs/guides/connect-a-model/#keep-every-message-on-one-provider) can receive a new chat or review. Versions 0.98.0 through 0.100.1 can switch providers automatically. |
| You list models, save an Anthropic or OpenRouter key, or run `doctor` | The provider can receive a model lookup with its key. This sends no prompt. The Codex list comes from the installed CLI. |
| You build firmware | Docker downloads the firmware sources and build images, at fixed versions |
| You add a board or start blank | keyloom may download that board's layout file or default keymap |
| You install or update | The release comes from GitHub. So do Zapp and kanata, if you ask keyloom to get them. |

## What never goes to a model

Typing recordings, the passage and the text you typed.

If you ask about your typing, the model gets a summary instead: counts, findings, key names and the median time between keys for each finger. For a suggested setting it also gets a few examples, such as `F then J`, with how long the key was down.

## Read the code

keyloom is open source under the [AGPL-3.0](https://github.com/planetaryescape/keyloom/blob/main/LICENSE). You can check all of this in the [repository](https://github.com/planetaryescape/keyloom).
