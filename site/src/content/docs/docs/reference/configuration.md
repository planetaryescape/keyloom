---
title: Set defaults and paths
description: The config file, environment variables and folders that keyloom reads when it starts.
sidebar:
  label: Configuration
---

You don't need any of this to use keyloom. Use it to fix a model for a server, move your library, or run keyloom where there is no key store.

## Set the default model

```sh
keyloom provider use anthropic --model claude-opus-5-5
```

This writes `config.json` in your [library folder](#find-your-files), and **Settings** writes the same file. It never holds a key. You can edit it by hand to set the effort or the default server port as well:

```json
{
  "server": {
    "port": 4477
  },
  "agent": {
    "provider": "anthropic",
    "model": "claude-opus-5-5",
    "effort": "high"
  }
}
```

`server.port` sets the default port for `keyloom serve` when you don't pass `--port`. `effort` is `low`, `medium`, `high`, `xhigh` or `max`. keyloom refuses a file with a name it doesn't know, and says which one. Check the result:

```sh
keyloom provider status
```

A flag wins over a variable, and a variable wins over the file. A provider override disables the backup.

To [allow a backup](/docs/guides/connect-a-model/#keep-every-message-on-one-provider), add `--backup PROVIDER` to `keyloom provider use`. This sets `agent.backup`. Omit the option to remove it. Include `--model MODEL` each time to keep a custom model. No backup is the default.

## Set environment variables

Set these where keyloom starts. An open server has to be restarted to read them.

| Variable | What it does |
|---|---|
| `KEYLOOM_PROVIDER` | Fixes the provider to `anthropic`, `openrouter`, `codex` or `openai` and disables the backup. |
| `ANTHROPIC_API_KEY` | The Anthropic key. It wins over a saved one. |
| `OPENROUTER_API_KEY` | The OpenRouter key. It wins over a saved one. |
| `CODEX_API_KEY` | Makes Codex bill an API account |
| `KEYLOOM_OPENAI_BASE_URL`, `KEYLOOM_OPENAI_API_KEY` | The address and key of your own server. Set both together. |
| `KEYLOOM_CODEX_BIN` | The Codex CLI to run, if it isn't on your `PATH` |
| `KEYLOOM_KANATA_BIN` | The kanata to run, in place of the one keyloom finds |
| `KEYLOOM_DOCKER_AUTOSTART` | `0` stops keyloom starting Docker when a build needs it |
| `XDG_DATA_HOME` | Moves your library to `$XDG_DATA_HOME/keyloom` |
| `XDG_CACHE_HOME` | Moves firmware sources and build files to `$XDG_CACHE_HOME/keyloom`. Docker must be able to see that folder. |

For one command:

```sh
KEYLOOM_PROVIDER=codex keyloom provider status
```

## Find your files

| What | Where |
|---|---|
| Library: layouts, history, conversations, recordings and `config.json` | `~/.local/share/keyloom` |
| Firmware sources and build files | `~/.cache/keyloom` |
| The Mac app's log | `~/Library/Logs/dev.planetaryescape.keyloom/keyloom.log` |

To use another library for one command, put `--data-dir` before it:

```sh
keyloom --data-dir ~/keyloom-test layout list
```

## Run next to another keyloom

One server serves a library at a time. If one is running, `keyloom serve` stops and tells you. Then choose:

```sh
keyloom serve --reuse
keyloom serve --replace
```

`--reuse` prints the address of the server that is running. `--replace` waits for it to finish any keyboard write, stops it and starts this one. It refuses if the other server is newer.

`--port` chooses the port. The default is 4477, and `--port 0` picks a free one:

```sh
keyloom serve --port 0
```

## See also

- [All `serve` options](/docs/reference/cli/serve/)
- [Connect a model](/docs/guides/connect-a-model/)
