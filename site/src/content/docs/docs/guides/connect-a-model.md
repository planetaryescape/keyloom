---
title: Connect a model for Ask
description: Choose Anthropic, OpenRouter, Codex or your own server, and check which one answers.
sidebar:
  label: Connect a model
---

In step 3 of setup, choose a provider and model, then **Save and open**. You can change the choice in **Settings → Agent for new conversations**. [Ask](/docs/guides/ask/) and suggestions in a full Board Review use this model. To edit by hand, choose **Skip for now**.

## Choose a provider

| Provider | What it needs |
|---|---|
| Codex | The Codex CLI and **Sign in with ChatGPT**. It uses your ChatGPT plan. |
| Anthropic | An API key |
| OpenRouter | An API key |
| OpenAI compatible | The URL of a server you trust, and a model on it that supports function calls |

Without a choice, keyloom uses the first of Anthropic, OpenRouter and Codex that is ready. Check the [backup setting](#keep-every-message-on-one-provider) before sharing a layout.

### Codex

1. Choose **ChatGPT via Codex**. If prompted, install the Codex CLI.
2. If you need to sign in, choose **Sign in with ChatGPT** and finish in your browser.
3. Choose a model or select **Enter model ID**. Codex lists its built-in models. Your account determines which ones you can use.
4. In setup, choose **Save and open**. In Settings, choose **Use for new conversations**.

If the picker says **Codex · API key**, Codex is billing an API account and not your plan. `codex login status` shows which one it uses.

### Anthropic or OpenRouter

Paste the key in the app. From the terminal, pipe the key in, so that it stays out of your shell history. On a Mac, copy the key and run:

```sh
pbpaste | keyloom provider key set anthropic
```

Use `openrouter` in place of `anthropic` for OpenRouter. keyloom checks the key with the provider before it saves it. The check spends no tokens.

Keys go in the macOS Keychain or the Linux Secret Service. You can set `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY` where keyloom starts instead.

### Your own server

Choose **OpenAI compatible** for a local or hosted Chat Completions server. Enter the base URL and a key if the server requires one. Choose **List models**. This sends a request to the server without saving the key or sending a message. If the server has no list, type the model ID. The model must support function calls.

To use Ollama from the terminal, replace `MODEL` with an ID from the list.

```sh
keyloom provider models openai --base-url http://localhost:11434/v1
keyloom provider use openai --base-url http://localhost:11434/v1 --model MODEL
```

- Include the version in the URL. Leave off `/chat/completions`.
- Use HTTPS for a server on another machine. Plain HTTP works on `localhost`, `127.0.0.1` and `[::1]`.
- If it needs a key, add `--key-stdin` and pipe the key in. Don't put it in the command.

## Check which one is active

```sh
keyloom provider status
```

```text
Active provider: codex (model: gpt-6.1-sol, effort: medium)
Backup provider: none

Available providers:
PROVIDER    STATUS       DEFAULT MODEL              SETUP / CREDENTIAL
anthropic   needs setup  claude-opus-5-5            Save a key with `keyloom provider key set anthropic`, ...
openrouter  needs setup  anthropic/claude-opus-5.5  Save a key with `keyloom provider key set openrouter`, ...
codex       ready        gpt-6.1-sol                Codex
openai      needs setup  gpt-4.1-mini               Choose a Chat Completions base URL and model in Settings.
```

This spends no tokens. Your first message is the real test.

## Keep every message on one provider

Leave **No backup** selected. If the provider runs out of credits or reaches a usage or rate limit, keyloom stops. This is the default, even if you have other accounts set up.

To allow a backup, choose one connected **Backup provider**. Check the model and destination before you save. After a limit, keyloom can send that provider the first message of a new conversation or a full Board Review. Charges can apply. To keep a custom Codex model, replace `MODEL` with its ID in both commands. Run `keyloom provider use codex --model MODEL --backup anthropic` to allow a backup. To turn it off, run `keyloom provider use codex --model MODEL`.

Keep the desktop app and CLI on the same version. Before you downgrade, select **No backup** in the newer app and save. Version 0.100.1 rejects a config with `agent.backup` even if you set `KEYLOOM_PROVIDER`.

Versions 0.98.0 through 0.100.1 can switch providers automatically. To keep those versions on one provider, set it when you start keyloom. This also disables a saved backup in newer versions.

```sh
KEYLOOM_PROVIDER=anthropic keyloom serve
```


A conversation stays with the provider that answered its first message. To switch, choose **New conversation**.

For one message from the terminal, `--provider` does the same as the variable:

```sh
keyloom chat "My Moonlander" "What does the key next to Enter do?" --provider anthropic
```

## Change provider later

A new choice applies to new conversations. An open conversation stays with the provider it started on. Choose **New conversation** to use the new one.

If your choice doesn't stick, look at `locked_by` in `keyloom provider status --json`. `KEYLOOM_PROVIDER` in your environment, or `--provider` on the command that started the server, wins over the saved choice.
