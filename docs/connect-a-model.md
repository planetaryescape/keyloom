# Connect a model and check which server answers

Choose a provider and model in step 3 of setup. Choose **Save and open** to use them for new conversations. Choose **Skip for now** to keep the current settings and edit by hand. To change your choice later, open **Settings → Agent for new conversations** and select **Change** or **Set up**.

## Keep every message on one provider

Keep the desktop app and CLI on the same version. Versions 0.98.0 through 0.100.1 can switch providers automatically. Version 0.100.1 rejects a config with `agent.backup`. Before you downgrade, choose **No backup** and save.

Leave **No backup** selected. A usage limit, rate limit or lack of credits stops the request. To disable backups for a single launch, set `--provider` or `KEYLOOM_PROVIDER`.

```sh
KEYLOOM_PROVIDER=anthropic keyloom serve
```

To allow a second provider, choose a connected **Backup provider**. Check its model and destination before saving. If the first provider reaches a limit, the backup receives the first message of a new chat or a full board review. Charges can apply. To keep a custom Codex model, replace `MODEL` with its ID in both commands. Run `keyloom provider use codex --model MODEL --backup anthropic` to allow a backup. Run `keyloom provider use codex --model MODEL` to remove the backup.

Reopen an existing chat to stay with the provider that [answered its first message](issues/backup-model-not-kept-for-the-conversation.md). A chat keeps its recorded model and compatible server URL. [Older chats without a model ID](blueprint/19-model-providers.md#choosing-a-provider) can use a new default for the same provider.

## Sign in with ChatGPT

Choose **ChatGPT via Codex**. If prompted, install the Codex CLI. Choose **Sign in with ChatGPT** and finish in the browser. If you already signed in, choose a model directly. The list comes from the installed Codex CLI. Access depends on your account. Use **Enter model ID** for a model missing from the list. In Settings, choose **Use for new conversations**.

If you see **Codex · API key**, Codex is using API billing. Check the login in the environment that starts keyloom.

```sh
codex login status
keyloom provider models codex
keyloom provider status --json
```

## Connect a local or hosted server

Choose **OpenAI compatible**. Enter the base URL for Chat Completions, including any API version or tenant path. Leave off `/chat/completions`. Supply a key if the server requires one. Choose **List models** or enter the exact model ID. Choose a model that supports function calls. Listing models sends the key to the server without sending a message or saving the key.

To try the CLI without changing your usual default, run the following from the repository root in a POSIX shell. Replace `MODEL` with a model your local server offers. The example uses a fresh directory and a public Moonlander layout. Check the status before sending a message.

```sh
scratch="$(mktemp -d)"
keyloom --data-dir "$scratch" import test/fixtures/oryx/synchronized --board zsa/moonlander --name Fixture --activities none
keyloom --data-dir "$scratch" provider models openai --base-url http://localhost:11434/v1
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
