---
title: "keyloom chat"
description: "talk to the agent about a layout; streams its reply and prints any proposals. Choose a model with keyloom provider use"
editUrl: false
sidebar:
  label: "chat"
---

Talk to the agent about a layout; streams its reply and prints any proposals. Choose a model with keyloom provider use.

```sh
keyloom chat [options] [layout] [message]
```

| Argument | Description |
|---|---|
| `layout` | layout ID or name (optional when there is only one layout) |
| `message` | one message; the same as --message |

| Option | Description |
|---|---|
| `--message <text>` | send one message and exit instead of starting an interactive chat |
| `--conversation <id>` | continue this conversation |
| `--select <layer:positions>` | keys selected on a layer, such as layer-0:29,30,31 |
| `--provider <provider>` | model provider for a new conversation: anthropic, openrouter, codex, openai (default: the config, then the first one with a credential) |
