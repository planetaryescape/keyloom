# Connect a model and check which server answers

Choose a default for new conversations. If you want to keep a chat on its current server, reopen it from conversation history. The chat keeps its provider, any recorded model and its compatible server URL. [Older chats without a model ID](blueprint/19-model-providers.md#choosing-a-provider) can use a new default for the same provider.

## Keep every message on one provider

Set the provider where you start keyloom. This example uses Anthropic for the running server:

```sh
KEYLOOM_PROVIDER=anthropic keyloom serve
```

Without this setting or `--provider`, a new chat can move to another provider you set up. It moves when the first one is out of credits or over a usage or rate limit. keyloom tries the ready providers in this order: Anthropic, OpenRouter, Codex, then your compatible server. Full board reviews do the same. A default saved in Settings doesn't stop the move. This behaviour shipped in v0.98.0.

An existing chat stays on its first provider and shows the limit instead, even when another provider [answered its first message](issues/backup-model-not-kept-for-the-conversation.md). `keyloom provider status` lists the providers that are ready.

## Sign in with ChatGPT

In **Settings → Agent for new conversations**, choose **Change** or **Set up**, then **Codex**. If prompted, install the Codex CLI. Choose **Sign in with ChatGPT** and finish in the browser. Choose **Use for new conversations**. Open **New conversation** and check the model beside Send.

If you see **Codex · API key**, Codex is using API billing. Check the login in the environment that starts keyloom.

```sh
codex login status
keyloom provider status --json
```

## Connect a local or hosted server

Choose **OpenAI compatible** in the same picker. Enter the base URL, including any API version or tenant path. Leave off `/chat/completions`. Enter the exact model ID the server uses. The model must support function calls. Supply a key if the server requires one. Choose **Use for new conversations**.

To try the CLI without changing your usual default, run the following from the repository root in a POSIX shell. Replace `MODEL` with a model your local server offers. The example uses a fresh directory and a public Moonlander layout. Check the status before sending a message.

```sh
scratch="$(mktemp -d)"
keyloom --data-dir "$scratch" import test/fixtures/oryx/synchronized --board zsa/moonlander --name Fixture --activities none
keyloom --data-dir "$scratch" provider use openai --base-url http://localhost:11434/v1 --model MODEL
keyloom --data-dir "$scratch" provider status --json
```

Check `active.provider` for `openai` and `active.model` for your model. Find the `openai` entry in `providers` and check its `endpoint`. If `locked_by` names `KEYLOOM_PROVIDER` or `--provider`, change that setting where you start keyloom. A saved default cannot override it.

**Configured** means keyloom has settings for the server. The next command sends data to that server and may cost money. If you trust the destination, request a layout read. Check the reply against the fixture. If you operate the server, check which model received the request.

```sh
keyloom --data-dir "$scratch" chat Fixture "Read my first layer."
keyloom --data-dir "$scratch" layout show Fixture
```

## Change a key without moving an existing conversation

Use HTTPS for remote servers. HTTP works on `localhost`, `127.0.0.1` and `[::1]`. Keep credentials, query parameters and fragments out of the URL. The server receives the messages and layout information the agent requests.

A scratch directory isolates layouts and defaults. Keyloom uses the same saved key for a base URL across data directories. Before replacing or forgetting a key, check the URL and the credential source.

```sh
keyloom provider status --json
keyloom provider use --help
```

- To replace a saved key, enter it in the picker for that URL. From the CLI, pipe it into `keyloom provider use openai --base-url URL --model MODEL --key-stdin`. Keep the key out of command arguments.
- To remove it, select **Forget this endpoint’s saved key** and save. The CLI equivalent uses `--forget-key` in place of `--key-stdin`. Both commands also select that server for new chats. Older chats that use it may need another key.
- Without a system key store, set `KEYLOOM_OPENAI_BASE_URL` and `KEYLOOM_OPENAI_API_KEY` together where keyloom starts. A key alone belongs to `https://api.openai.com/v1`. A matching environment key takes precedence. Restart the process that runs the server. If you started `keyloom serve` in a terminal, the desktop app can reuse it. Wait for any keyboard write to finish, then restart that server in the updated environment and reopen the app. If the app started its own server, quit and reopen the app.

To move to a different server, choose the new URL and model, then start **New conversation**. To check an older chat, reopen it and send a follow-up only if you still trust its original server.

## See also

- [Choose among all four providers](../README.md#ai-providers)
- [Recover a reply after losing the connection](recover-work.md#resume-reading-an-accepted-reply)
- [How keyloom selects a provider](blueprint/19-model-providers.md#choosing-a-provider)
