---
title: Connect a model for Ask
description: Choose Anthropic, OpenRouter, Codex or your own server, and check which one answers.
sidebar:
  label: Connect a model
---

Open **Settings → Agent for new conversations** and choose a provider. You need this for [Ask](/docs/guides/ask/) and for the suggestions in a full Board Review. Nothing else in keyloom needs a model.

## Choose a provider

| Provider | What it needs |
|---|---|
| Codex | The Codex CLI and **Sign in with ChatGPT**. It uses your ChatGPT plan. |
| Anthropic | An API key |
| OpenRouter | An API key |
| OpenAI compatible | The URL of a server you trust, and a model on it that supports function calls |

If you don't choose, keyloom uses the first of Anthropic, OpenRouter and Codex that is ready.

### Codex

1. Choose **Codex**. If keyloom doesn't find the Codex CLI, it offers to install it.
2. Choose **Sign in with ChatGPT** and finish in your browser.
3. Choose **Use for new conversations**.

If the picker says **Codex · API key**, Codex is billing an API account and not your plan. `codex login status` shows which one it uses.

### Anthropic or OpenRouter

Paste the key in the app. From the terminal, pipe the key in, so that it stays out of your shell history. On a Mac, copy the key and run:

```sh
pbpaste | keyloom provider key set anthropic
```

Use `openrouter` in place of `anthropic` for OpenRouter. keyloom checks the key with the provider before it saves it. The check spends no tokens.

Keys go in the macOS Keychain or the Linux Secret Service. You can set `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY` where keyloom starts instead.

### Your own server

Any server with an OpenAI-style Chat Completions API works, such as Ollama on your own machine. Replace `MODEL` with a model you have:

```sh
keyloom provider use openai --base-url http://localhost:11434/v1 --model MODEL
```

- Include the version in the URL. Leave off `/chat/completions`.
- Use HTTPS for a server on another machine. Plain HTTP works on `localhost` only.
- If it needs a key, add `--key-stdin` and pipe the key in. Don't put it in the command.

## Check which one is active

```sh
keyloom provider status
```

```text
Active provider: codex (model: gpt-6.1-sol, effort: medium)

PROVIDER    STATUS       DEFAULT MODEL              SETUP / CREDENTIAL
anthropic   needs setup  claude-opus-5-5            Save a key with `keyloom provider key set anthropic`, ...
codex       ready        gpt-6.1-sol                Codex
```

This spends no tokens. Your first message is the real test.

## Change provider later

A new choice applies to new conversations. An open conversation stays with the provider it started on. Choose **New conversation** to use the new one.

If your choice doesn't stick, look at `locked_by` in `keyloom provider status --json`. `KEYLOOM_PROVIDER` in your environment, or `--provider` on the command that started the server, wins over the saved choice.
