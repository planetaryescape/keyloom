---
title: "keyloom provider"
description: "show and switch the model provider (anthropic, openrouter, codex, openai)"
editUrl: false
sidebar:
  label: "provider"
---

Show and switch the model provider (anthropic, openrouter, codex, openai).

```sh
keyloom provider [options] <command>
```

## keyloom provider status

Show the configured model provider, model, and availability of all providers.

```sh
keyloom provider status [options]
```

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |

## keyloom provider models

List model IDs without saving a choice or sending a message.

```sh
keyloom provider models [options] <provider>
```

| Argument | Description |
|---|---|
| `provider` | the provider to check: anthropic, openrouter, codex, openai |

| Option | Description |
|---|---|
| `--base-url <url>` | OpenAI compatible base URL, including the API version |
| `--key-stdin` | read the key for this request from stdin |

## keyloom provider use

Set the default provider and optional model in config.json.

```sh
keyloom provider use [options] <provider>
```

| Argument | Description |
|---|---|
| `provider` | the provider to use: anthropic, openrouter, codex, openai |

| Option | Description |
|---|---|
| `--base-url <url>` | OpenAI compatible base URL, including the API version |
| `--key-stdin` | save the API key from stdin for this endpoint |
| `--forget-key` | forget this endpoint’s saved API key |
| `--backup <provider>` | try only this ready provider on limits or exhausted credits (default: no backup) |
| `--model <model>` | optional model ID to configure for this provider |
| `--json` | print JSON, whatever the output format |

## keyloom provider key

Save or forget an API key in the system key store (the environment still wins).

```sh
keyloom provider key [options] <command>
```

### keyloom provider key set

Check the key piped on stdin with the provider, then save it in the Keychain or system keyring.

```sh
keyloom provider key set [options] <provider>
```

| Argument | Description |
|---|---|
| `provider` | the provider the key is for: anthropic, openrouter |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |

### keyloom provider key forget

Remove a key keyloom saved; a key in the environment is untouched.

```sh
keyloom provider key forget [options] <provider>
```

| Argument | Description |
|---|---|
| `provider` | the provider: anthropic, openrouter |

| Option | Description |
|---|---|
| `--json` | print JSON, whatever the output format |
