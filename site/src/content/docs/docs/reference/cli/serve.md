---
title: "keyloom serve"
description: "start the local web app and open it in the browser"
editUrl: false
sidebar:
  label: "serve"
---

Start the local web app and open it in the browser.

```sh
keyloom serve [options]
```

| Option | Description |
|---|---|
| `--port <port>` | port on 127.0.0.1; 0 picks a free one (default: config.json server.port, or 4477) |
| `--no-open` | don't open the browser |
| `--exit-on-stdin-close` | stop when standard input closes, so a parent that dies can't leave this server running (the desktop app uses it) |
| `--reuse` | if keyloom is already serving this data directory, print its URL and exit 0 instead of failing (the desktop app uses it) |
| `--replace` | if another keyloom is serving this data directory, stop it (after it finishes any keyboard write) and serve from this one; refused if that server is newer |
| `--client-protocol <n>` | the desktop protocol the caller was built for (the desktop app passes it); refuses to start if this keyloom speaks another, and makes --reuse refuse a server that does. With --exit-on-stdin-close it also lets the page restart keyloom, because the caller starts it again |
| `--board-dev <board>` | contributors: show a board's keys with their position numbers instead of your layouts; takes a board ID under ./boards or a board folder |
| `--provider <provider>` | model provider for new chats: anthropic, openrouter, codex, openai (default: the config, then the first one with a credential) |
